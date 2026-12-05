/*
# Mutual review ban, remembered review opt-out, voter list after finals

1. Schema changes
- `app_users`: new column `default_reviews_disabled` (boolean, NOT NULL, default false).
  Remembers the author's «Запретить рецензии» choice so it is pre-filled in future games
  until the author unchecks it. Existing users default to false; no data is lost.

2. Function changes
- get_app_state:
  - Returns `default_reviews_disabled` for the current user.
  - The `liked_by` voter list is now only populated when the game is in the 'results'
    phase; during voting the names stay hidden (likes_count stays visible everywhere).
- submit_poem / update_poem: save the author's «Запретить рецензии» choice into
  `app_users.default_reviews_disabled` so future games pre-fill it.
- add_review:
  - New server-enforced mutual ban: if the reviewer has submitted at least one poem in
    the SAME game with reviews_disabled = true, they may not review other poems in this
    game. The server rejects it even if the UI is bypassed.
- admin_add_review_as: unchanged (admin-added reader reviews are allowed regardless).

3. Security
- All functions remain SECURITY DEFINER with pinned search_path; role/status checks inside.
- Base tables remain locked (no grants, RLS on, no policies).
- Voter identities stay hidden until the results phase.

4. Notes
- No destructive operations; the new column is added with a default so existing data is preserved.
*/

ALTER TABLE app_users ADD COLUMN IF NOT EXISTS default_reviews_disabled boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION get_app_state(p_vk_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_me app_users;
  v_game games;
  v_phase text;
  v_result jsonb;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT * INTO v_me FROM app_users WHERE vk_id = v_vk;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('game', NULL, 'phase', 'no_game', 'poems', '[]'::jsonb);
  END IF;
  SELECT * INTO v_game FROM games ORDER BY created_at DESC, game_number DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('game', NULL, 'phase', 'no_game', 'poems', '[]'::jsonb);
  END IF;
  v_phase := phase_between(v_game.submission_deadline, v_game.voting_deadline);

  WITH poem_data AS (
    SELECT
      p.id,
      p.number,
      p.title,
      p.body,
      p.created_at,
      p.reviews_disabled,
      (SELECT count(*) FROM poem_likes l WHERE l.poem_id = p.id)::int AS likes_count,
      EXISTS (SELECT 1 FROM poem_likes l WHERE l.poem_id = p.id AND l.vk_id = v_vk) AS liked_by_me,
      (p.author_vk_id = v_vk) AS is_mine,
      CASE
        WHEN v_phase = 'results' THEN (
          SELECT jsonb_build_object(
            'vk_id', u.vk_id,
            'first_name', u.first_name,
            'last_name', u.last_name,
            'photo_url', u.photo_url
          )
          FROM app_users u WHERE u.vk_id = p.author_vk_id
        )
        ELSE NULL
      END AS author,
      CASE WHEN v_phase = 'results' THEN (
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'vk_id', l.vk_id,
          'first_name', lu.first_name,
          'last_name', lu.last_name,
          'photo_url', lu.photo_url
        ) ORDER BY l.created_at), '[]'::jsonb)
        FROM poem_likes l
        JOIN app_users lu ON lu.vk_id = l.vk_id
        WHERE l.poem_id = p.id AND lu.status = 'approved'
      ) ELSE '[]'::jsonb END AS liked_by,
      CASE WHEN p.reviews_disabled THEN '[]'::jsonb ELSE (
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', r.id, 'body', r.body, 'created_at', r.created_at
        ) ORDER BY r.created_at), '[]'::jsonb)
        FROM reviews r WHERE r.poem_id = p.id
      ) END AS reviews
    FROM poems p
    WHERE p.game_id = v_game.id
  )
  SELECT jsonb_build_object(
    'game', jsonb_build_object(
      'id', v_game.id,
      'number', v_game.game_number,
      'theme', v_game.theme,
      'submission_deadline', v_game.submission_deadline,
      'voting_deadline', v_game.voting_deadline,
      'allow_disable_reviews', v_game.allow_disable_reviews
    ),
    'phase', v_phase,
    'me_status', v_me.status,
    'default_reviews_disabled', v_me.default_reviews_disabled,
    'users_summary', CASE WHEN v_me.role IN ('admin', 'super_admin') THEN (
      SELECT jsonb_build_object(
        'pending', count(*) FILTER (WHERE status = 'pending'),
        'approved', count(*) FILTER (WHERE status = 'approved')
      ) FROM app_users
    ) ELSE NULL END,
    'poems', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id,
        'number', number,
        'title', title,
        'body', body,
        'created_at', created_at,
        'likes_count', likes_count,
        'liked_by_me', liked_by_me,
        'is_mine', is_mine,
        'reviews_disabled', reviews_disabled,
        'author', author,
        'liked_by', liked_by,
        'reviews', reviews
      ) ORDER BY number)
      FROM poem_data
    ), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION submit_poem(p_vk_id text, p_title text, p_body text, p_reviews_disabled boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_me app_users;
  v_game games;
  v_number int;
  v_id uuid;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT * INTO v_me FROM app_users WHERE vk_id = v_vk;
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден'; END IF;
  IF v_me.status <> 'approved' THEN RAISE EXCEPTION 'Доступ закрыт: заявка не одобрена'; END IF;
  SELECT * INTO v_game FROM games ORDER BY created_at DESC, game_number DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Игра ещё не создана'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'submission' THEN
    RAISE EXCEPTION 'Приём стихов закрыт';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Текст стихотворения не может быть пустым';
  END IF;
  IF (SELECT count(*) FROM poems WHERE game_id = v_game.id AND author_vk_id = v_vk) >= 3 THEN
    RAISE EXCEPTION 'Лимит: не более 3 стихотворений на игру';
  END IF;
  SELECT COALESCE(max(number), 0) + 1 INTO v_number FROM poems WHERE game_id = v_game.id;
  INSERT INTO poems (game_id, author_vk_id, title, body, number, reviews_disabled)
  VALUES (v_game.id, v_vk, btrim(coalesce(p_title, '')), btrim(p_body), v_number,
          v_game.allow_disable_reviews AND COALESCE(p_reviews_disabled, false))
  RETURNING poems.id INTO v_id;

  UPDATE app_users SET default_reviews_disabled = COALESCE(p_reviews_disabled, false)
  WHERE vk_id = v_vk;

  RETURN jsonb_build_object('id', v_id, 'number', v_number);
END;
$$;

CREATE OR REPLACE FUNCTION update_poem(p_vk_id text, p_poem_id uuid, p_title text, p_body text, p_reviews_disabled boolean DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_game games;
  v_reviews_disabled boolean;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT g.* INTO v_game FROM poems p JOIN games g ON g.id = p.game_id WHERE p.id = p_poem_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Стихотворение не найдено'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'submission' THEN
    RAISE EXCEPTION 'Редактирование закрыто';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Текст стихотворения не может быть пустым';
  END IF;
  v_reviews_disabled := v_game.allow_disable_reviews AND COALESCE(p_reviews_disabled, false);
  UPDATE poems SET title = btrim(coalesce(p_title, '')), body = btrim(p_body), reviews_disabled = v_reviews_disabled
  WHERE id = p_poem_id AND author_vk_id = v_vk;
  IF NOT FOUND THEN RAISE EXCEPTION 'Можно редактировать только свои стихи'; END IF;
  UPDATE app_users SET default_reviews_disabled = COALESCE(p_reviews_disabled, false)
  WHERE vk_id = v_vk;
END;
$$;

CREATE OR REPLACE FUNCTION add_review(p_vk_id text, p_poem_id uuid, p_body text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_game games;
  v_reviews_disabled boolean;
  v_game_id uuid;
  v_id uuid;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT g.* INTO v_game FROM poems p JOIN games g ON g.id = p.game_id WHERE p.id = p_poem_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Стихотворение не найдено'; END IF;
  v_game_id := v_game.id;
  SELECT p.reviews_disabled INTO v_reviews_disabled FROM poems p WHERE p.id = p_poem_id;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Рецензии принимаются только во время голосования';
  END IF;
  IF v_reviews_disabled THEN
    RAISE EXCEPTION 'Автор запретил рецензии к этому стиху';
  END IF;
  IF EXISTS (
    SELECT 1 FROM poems p
    WHERE p.game_id = v_game_id AND p.author_vk_id = v_vk AND p.reviews_disabled = true
  ) THEN
    RAISE EXCEPTION 'Сначала разрешите рецензии на свои стихи';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Рецензия не может быть пустой';
  END IF;
  INSERT INTO reviews (poem_id, body) VALUES (p_poem_id, btrim(p_body))
  RETURNING reviews.id INTO v_id;
  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION get_app_state(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION submit_poem(text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION update_poem(text, uuid, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION add_review(text, uuid, text) TO anon, authenticated;
