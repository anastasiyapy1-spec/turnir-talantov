/*
# Closed club, review settings, and admin tooling

1. Schema changes
- `app_users`: new column `status` ('pending' | 'approved' | 'rejected', default 'approved').
  All existing users automatically become 'approved' via the default; new registrations
  created by register_or_login get 'pending' and require admin approval.
- `games`: new column `allow_disable_reviews` (boolean, default false). When false,
  reviews are open for every poem of the game; when true, authors may opt out per poem.
- `poems`: new column `reviews_disabled` (boolean, default false) — the author's
  per-poem opt-out (only meaningful when the game allows it).

2. Function changes
- register_or_login: new users get status 'pending'; existing users keep their status.
- get_app_state: filters poems' reviews by reviews_disabled; hides non-approved users
  from like lists; adds `me_status` and admin-only `users_summary`.
- submit_poem / update_poem: optional title; per-poem reviews_disabled flag validated
  against the game's allow_disable_reviews setting.
- add_review: rejected if the poem has reviews_disabled. toggle_like: approved-only.
- create_game: new p_allow_disable_reviews parameter.
- set_role: super admin can grant/revoke 'super_admin' too (last-super-admin guarded).
- New admin functions: approve_user, reject_user, block_user, approve_by_vk_id,
  admin_add_poem, admin_toggle_like_as, admin_add_review_as, list_games_archive.
- list_users: now returns status as well.

3. Security
- All functions SECURITY DEFINER with pinned search_path; role/status checks inside.
- Base tables remain locked (no grants, RLS on, no policies).
- Author identity stays hidden until the voting deadline.

4. Notes
- No destructive operations; columns added with defaults so existing data is preserved.
*/

ALTER TABLE app_users ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved';
ALTER TABLE app_users ADD CONSTRAINT app_users_status_check CHECK (status IN ('pending', 'approved', 'rejected')) NOT VALID;
ALTER TABLE app_users VALIDATE CONSTRAINT app_users_status_check;

ALTER TABLE games ADD COLUMN IF NOT EXISTS allow_disable_reviews boolean NOT NULL DEFAULT false;
ALTER TABLE poems ADD COLUMN IF NOT EXISTS reviews_disabled boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION register_or_login(
  p_vk_id text, p_first_name text DEFAULT '', p_last_name text DEFAULT '', p_photo_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_role text;
  v_status text;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  IF v_vk = '' THEN
    RAISE EXCEPTION 'Укажите ID пользователя';
  END IF;
  INSERT INTO app_users (vk_id, first_name, last_name, photo_url, status)
  VALUES (v_vk, btrim(coalesce(p_first_name, '')), btrim(coalesce(p_last_name, '')), p_photo_url, 'pending')
  ON CONFLICT (vk_id) DO UPDATE SET
    first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    photo_url = COALESCE(EXCLUDED.photo_url, app_users.photo_url);
  SELECT role, status INTO v_role, v_status FROM app_users WHERE vk_id = v_vk;
  RETURN jsonb_build_object(
    'vk_id', v_vk,
    'first_name', (SELECT first_name FROM app_users WHERE vk_id = v_vk),
    'last_name', (SELECT last_name FROM app_users WHERE vk_id = v_vk),
    'photo_url', (SELECT photo_url FROM app_users WHERE vk_id = v_vk),
    'role', v_role,
    'status', v_status
  );
END;
$$;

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
      (
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'vk_id', l.vk_id,
          'first_name', lu.first_name,
          'last_name', lu.last_name,
          'photo_url', lu.photo_url
        ) ORDER BY l.created_at), '[]'::jsonb)
        FROM poem_likes l
        JOIN app_users lu ON lu.vk_id = l.vk_id
        WHERE l.poem_id = p.id AND lu.status = 'approved'
      ) AS liked_by,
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
END;
$$;

CREATE OR REPLACE FUNCTION toggle_like(p_vk_id text, p_poem_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_status text;
  v_game games;
  v_liked boolean;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT status INTO v_status FROM app_users WHERE vk_id = v_vk;
  IF v_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Голосовать могут только одобренные участники';
  END IF;
  SELECT g.* INTO v_game FROM poems p JOIN games g ON g.id = p.game_id WHERE p.id = p_poem_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Стихотворение не найдено'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Голосование сейчас не идёт';
  END IF;
  IF EXISTS (SELECT 1 FROM poem_likes WHERE poem_id = p_poem_id AND vk_id = v_vk) THEN
    DELETE FROM poem_likes WHERE poem_id = p_poem_id AND vk_id = v_vk;
    v_liked := false;
  ELSE
    INSERT INTO poem_likes (poem_id, vk_id) VALUES (p_poem_id, v_vk);
    v_liked := true;
  END IF;
  RETURN jsonb_build_object('liked', v_liked);
END;
$$;

CREATE OR REPLACE FUNCTION add_review(p_vk_id text, p_poem_id uuid, p_body text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_game games;
  v_reviews_disabled boolean;
  v_id uuid;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT g.* INTO v_game FROM poems p JOIN games g ON g.id = p.game_id WHERE p.id = p_poem_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Стихотворение не найдено'; END IF;
  SELECT p.reviews_disabled INTO v_reviews_disabled FROM poems p WHERE p.id = p_poem_id;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Рецензии принимаются только во время голосования';
  END IF;
  IF v_reviews_disabled THEN
    RAISE EXCEPTION 'Автор запретил рецензии к этому стиху';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Рецензия не может быть пустой';
  END IF;
  INSERT INTO reviews (poem_id, body) VALUES (p_poem_id, btrim(p_body))
  RETURNING reviews.id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION create_game(p_vk_id text, p_number int, p_theme text, p_allow_disable_reviews boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_sub timestamptz;
  v_vote timestamptz;
  v_id uuid;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут создавать игры';
  END IF;
  IF p_number IS NULL OR p_number < 1 THEN
    RAISE EXCEPTION 'Укажите номер игры';
  END IF;
  IF btrim(coalesce(p_theme, '')) = '' THEN
    RAISE EXCEPTION 'Укажите тему игры';
  END IF;
  v_sub := next_weekday_1200_msk(now(), 5);
  v_vote := next_weekday_1200_msk(v_sub + interval '1 minute', 6);
  INSERT INTO games (game_number, theme, submission_deadline, voting_deadline, allow_disable_reviews)
  VALUES (p_number, btrim(p_theme), v_sub, v_vote, COALESCE(p_allow_disable_reviews, false))
  ON CONFLICT (game_number) DO UPDATE SET theme = EXCLUDED.theme
  RETURNING games.id INTO v_id;
  RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION approve_user(p_vk_id text, p_target_vk_id text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут одобрять заявки';
  END IF;
  UPDATE app_users SET status = 'approved' WHERE vk_id = btrim(coalesce(p_target_vk_id, ''));
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION reject_user(p_vk_id text, p_target_vk_id text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_target_role text;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут отклонять заявки';
  END IF;
  SELECT role INTO v_target_role FROM app_users WHERE vk_id = btrim(coalesce(p_target_vk_id, ''));
  IF v_target_role = 'super_admin' THEN
    RAISE EXCEPTION 'Нельзя отклонить Главного админа';
  END IF;
  UPDATE app_users SET status = 'rejected' WHERE vk_id = btrim(coalesce(p_target_vk_id, ''));
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION block_user(p_vk_id text, p_target_vk_id text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_target_role text;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут блокировать участников';
  END IF;
  SELECT role INTO v_target_role FROM app_users WHERE vk_id = btrim(coalesce(p_target_vk_id, ''));
  IF v_target_role = 'super_admin' THEN
    RAISE EXCEPTION 'Нельзя заблокировать Главного админа';
  END IF;
  UPDATE app_users SET status = 'rejected' WHERE vk_id = btrim(coalesce(p_target_vk_id, ''));
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION approve_by_vk_id(p_vk_id text, p_target_ref text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_target text;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут одобрять заявки';
  END IF;
  v_target := regexp_replace(btrim(coalesce(p_target_ref, '')), '^https?://(m\.)?vk\.com/id', '');
  v_target := regexp_replace(v_target, '^id', '');
  IF v_target = '' OR v_target !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'Укажите числовой VK ID или ссылку вида vk.com/id123';
  END IF;
  UPDATE app_users SET status = 'approved' WHERE vk_id = v_target;
  IF NOT FOUND THEN
    INSERT INTO app_users (vk_id, first_name, last_name, status)
    VALUES (v_target, '', '', 'approved');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION admin_add_poem(p_vk_id text, p_author_ref text, p_title text, p_body text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_game games;
  v_author text;
  v_number int;
  v_id uuid;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут добавлять стихи за участников';
  END IF;
  SELECT * INTO v_game FROM games ORDER BY created_at DESC, game_number DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Игра ещё не создана'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'submission' THEN
    RAISE EXCEPTION 'Приём стихов закрыт';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Текст стихотворения не может быть пустым';
  END IF;
  v_author := regexp_replace(btrim(coalesce(p_author_ref, '')), '^https?://(m\.)?vk\.com/id', '');
  v_author := regexp_replace(v_author, '^id', '');
  IF v_author = '' OR v_author !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'Укажите числовой VK ID автора или ссылку вида vk.com/id123';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM app_users WHERE vk_id = v_author) THEN
    INSERT INTO app_users (vk_id, first_name, last_name, status) VALUES (v_author, '', '', 'approved');
  END IF;
  IF (SELECT count(*) FROM poems WHERE game_id = v_game.id AND author_vk_id = v_author) >= 3 THEN
    RAISE EXCEPTION 'У этого автора уже 3 стихотворения — лимит';
  END IF;
  SELECT COALESCE(max(number), 0) + 1 INTO v_number FROM poems WHERE game_id = v_game.id;
  INSERT INTO poems (game_id, author_vk_id, title, body, number)
  VALUES (v_game.id, v_author, btrim(coalesce(p_title, '')), btrim(p_body), v_number)
  RETURNING poems.id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'number', v_number);
END;
$$;

CREATE OR REPLACE FUNCTION admin_toggle_like_as(p_vk_id text, p_reader_ref text, p_poem_number int)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_game games;
  v_reader text;
  v_reader_name text;
  v_poem_id uuid;
  v_liked boolean;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут отмечать голоса читателей';
  END IF;
  SELECT * INTO v_game FROM games ORDER BY created_at DESC, game_number DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Игра ещё не создана'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Голосование сейчас не идёт';
  END IF;
  SELECT id INTO v_poem_id FROM poems WHERE game_id = v_game.id AND number = p_poem_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'Стих с номером % не найден', p_poem_number; END IF;
  v_reader := regexp_replace(btrim(coalesce(p_reader_ref, '')), '^https?://(m\.)?vk\.com/id', '');
  v_reader := regexp_replace(v_reader, '^id', '');
  IF v_reader <> '' AND v_reader ~ '^[0-9]+$' THEN
    v_reader_name := v_reader;
  ELSIF btrim(coalesce(p_reader_ref, '')) <> '' THEN
    v_reader_name := 'reader_' || lower(regexp_replace(btrim(p_reader_ref), '[^a-zA-Zа-яА-ЯёЁ0-9]', '', 'g'));
  ELSE
    RAISE EXCEPTION 'Укажите имя или VK ID читателя';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM app_users WHERE vk_id = v_reader_name) THEN
    INSERT INTO app_users (vk_id, first_name, status) VALUES (v_reader_name, btrim(coalesce(p_reader_ref, '')), 'approved');
  END IF;
  IF EXISTS (SELECT 1 FROM poem_likes WHERE poem_id = v_poem_id AND vk_id = v_reader_name) THEN
    DELETE FROM poem_likes WHERE poem_id = v_poem_id AND vk_id = v_reader_name;
    v_liked := false;
  ELSE
    INSERT INTO poem_likes (poem_id, vk_id) VALUES (v_poem_id, v_reader_name);
    v_liked := true;
  END IF;
  RETURN jsonb_build_object('liked', v_liked);
END;
$$;

CREATE OR REPLACE FUNCTION admin_add_review_as(p_vk_id text, p_reader_ref text, p_poem_number int, p_body text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_game games;
  v_reader_name text;
  v_poem_id uuid;
  v_reviews_disabled boolean;
  v_id uuid;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут добавлять рецензии за читателей';
  END IF;
  SELECT * INTO v_game FROM games ORDER BY created_at DESC, game_number DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Игра ещё не создана'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Рецензии принимаются только во время голосования';
  END IF;
  SELECT id, reviews_disabled INTO v_poem_id, v_reviews_disabled
  FROM poems WHERE game_id = v_game.id AND number = p_poem_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'Стих с номером % не найден', p_poem_number; END IF;
  IF v_reviews_disabled THEN
    RAISE EXCEPTION 'Автор запретил рецензии к этому стиху';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Рецензия не может быть пустой';
  END IF;
  IF btrim(coalesce(p_reader_ref, '')) <> '' THEN
    v_reader_name := 'reader_' || lower(regexp_replace(btrim(p_reader_ref), '[^a-zA-Zа-яА-ЯёЁ0-9]', '', 'g'));
    IF NOT EXISTS (SELECT 1 FROM app_users WHERE vk_id = v_reader_name) THEN
      INSERT INTO app_users (vk_id, first_name, status) VALUES (v_reader_name, btrim(p_reader_ref), 'approved');
    END IF;
  END IF;
  INSERT INTO reviews (poem_id, body) VALUES (v_poem_id, btrim(p_body))
  RETURNING reviews.id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION list_games_archive(p_vk_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_result jsonb;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  WITH finished AS (
    SELECT g.* FROM games g
    WHERE g.voting_deadline <= now()
    ORDER BY g.voting_deadline DESC
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', f.id,
    'number', f.game_number,
    'theme', f.theme,
    'voting_deadline', f.voting_deadline,
    'poems', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', p.id,
        'number', p.number,
        'title', p.title,
        'body', p.body,
        'likes_count', (SELECT count(*) FROM poem_likes l WHERE l.poem_id = p.id)::int,
        'reviews_disabled', p.reviews_disabled,
        'author', (
          SELECT jsonb_build_object('vk_id', u.vk_id, 'first_name', u.first_name, 'last_name', u.last_name, 'photo_url', u.photo_url)
          FROM app_users u WHERE u.vk_id = p.author_vk_id
        ),
        'liked_by', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'vk_id', l.vk_id, 'first_name', lu.first_name, 'last_name', lu.last_name, 'photo_url', lu.photo_url
          ) ORDER BY l.created_at), '[]'::jsonb)
          FROM poem_likes l JOIN app_users lu ON lu.vk_id = l.vk_id
          WHERE l.poem_id = p.id AND lu.status = 'approved'
        ),
        'reviews', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'body', r.body, 'created_at', r.created_at) ORDER BY r.created_at), '[]'::jsonb)
          FROM reviews r WHERE r.poem_id = p.id AND p.reviews_disabled = false
        )
      ) ORDER BY p.number), '[]'::jsonb)
      FROM poems p WHERE p.game_id = f.id
    )
  ) ORDER BY f.voting_deadline DESC), '[]'::jsonb)
  INTO v_result FROM finished f;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION list_users(p_vk_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_vk_id, ''));
  IF v_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Только админы могут просматривать список участников';
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'vk_id', u.vk_id,
      'first_name', u.first_name,
      'last_name', u.last_name,
      'photo_url', u.photo_url,
      'role', u.role,
      'status', u.status
    ) ORDER BY u.created_at)
    FROM app_users u
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION set_role(p_super_vk_id text, p_target_vk_id text, p_role text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_target_role text;
  v_super_count int;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE vk_id = btrim(coalesce(p_super_vk_id, ''));
  IF v_role <> 'super_admin' THEN
    RAISE EXCEPTION 'Только Главный админ может управлять ролями';
  END IF;
  IF p_role NOT IN ('user', 'admin', 'super_admin') THEN
    RAISE EXCEPTION 'Недопустимая роль';
  END IF;
  SELECT role INTO v_target_role FROM app_users WHERE vk_id = btrim(coalesce(p_target_vk_id, ''));
  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'Пользователь не найден';
  END IF;
  IF p_role <> 'super_admin' AND v_target_role = 'super_admin' THEN
    SELECT count(*) INTO v_super_count FROM app_users WHERE role = 'super_admin';
    IF v_super_count <= 1 THEN
      RAISE EXCEPTION 'Нельзя снять единственного Главного админа — сначала назначьте другого';
    END IF;
  END IF;
  UPDATE app_users SET role = p_role WHERE vk_id = btrim(coalesce(p_target_vk_id, ''));
END;
$$;

GRANT EXECUTE ON FUNCTION register_or_login(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_app_state(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION submit_poem(text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION update_poem(text, uuid, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION toggle_like(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION add_review(text, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_game(text, int, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION list_users(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION set_role(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION approve_user(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION reject_user(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION block_user(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION approve_by_vk_id(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_add_poem(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_toggle_like_as(text, text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_add_review_as(text, text, int, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION list_games_archive(text) TO anon, authenticated;
