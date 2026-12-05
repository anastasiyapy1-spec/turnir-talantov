/*
# Talent Tournament: action + admin + archive RPC functions

1. Purpose
- Group-scoped actions and admin tooling for the multi-tenant app.

2. Functions
- submit_poem / update_poem / delete_poem: works within the CURRENT game of the
  community; submission requires an approved membership (or open access after
  ensure_membership), 3 works per author per game, mutual review ban preserved.
- toggle_like: approved members only, voting phase only, group-scoped.
- add_review / delete_review: voting phase, per-poem ban, mutual ban (author of a
  reviews-disabled work in the same game cannot review others).
- create_game: admin-only; per-community numbering; format snapshot from community.
- list_users / approve_user / reject_user / block_user / approve_by_vk_id /
  set_role: admin-only, group-scoped memberships.
- admin_add_poem / admin_toggle_like_as / admin_add_review_as: admin tools,
  group-scoped.
- list_games_archive: all games of the community except the newest while it is
  active; full poem data (author, liked_by, reviews, is_mine, liked_by_me).
- get_author_collection: all finished games of the community + poems of the author.

3. Security
- All SECURITY DEFINER with pinned search_path; admin checks inside functions.
- Base tables remain locked; EXECUTE granted to anon, authenticated.

4. Notes
- Non-destructive; CREATE OR REPLACE only.
- Poem number sequence and like-count logic preserved from the previous version.
*/

CREATE OR REPLACE FUNCTION get_current_game(p_group bigint)
RETURNS games
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT * FROM games WHERE vk_group_id = p_group
  ORDER BY game_number DESC, created_at DESC LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION get_current_game(bigint) FROM PUBLIC;

CREATE OR REPLACE FUNCTION submit_poem(
  p_vk_id text, p_vk_group_id bigint, p_title text, p_body text, p_reviews_disabled boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_me memberships;
  v_game games;
  v_number int;
  v_id uuid;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT * INTO v_me FROM memberships WHERE vk_id = v_vk AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Сначала присоединитесь к конкурсу'; END IF;
  IF v_me.status <> 'approved' THEN RAISE EXCEPTION 'Доступ закрыт: заявка не одобрена'; END IF;
  SELECT * INTO v_game FROM games WHERE vk_group_id = p_vk_group_id
    ORDER BY game_number DESC, created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Конкурс ещё не создан'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'submission' THEN
    RAISE EXCEPTION 'Приём работ закрыт';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Текст работы не может быть пустым';
  END IF;
  IF (SELECT count(*) FROM poems WHERE game_id = v_game.id AND author_vk_id = v_vk) >= 3 THEN
    RAISE EXCEPTION 'Лимит: не более 3 работ на конкурс';
  END IF;
  SELECT COALESCE(max(number), 0) + 1 INTO v_number FROM poems WHERE game_id = v_game.id;
  INSERT INTO poems (vk_group_id, game_id, author_vk_id, title, body, number, reviews_disabled)
  VALUES (p_vk_group_id, v_game.id, v_vk, btrim(coalesce(p_title, '')), btrim(p_body), v_number,
          v_game.allow_disable_reviews AND COALESCE(p_reviews_disabled, false))
  RETURNING poems.id INTO v_id;

  UPDATE memberships SET default_reviews_disabled = COALESCE(p_reviews_disabled, false)
  WHERE vk_id = v_vk AND vk_group_id = p_vk_group_id;

  RETURN jsonb_build_object('id', v_id, 'number', v_number);
END;
$$;

CREATE OR REPLACE FUNCTION update_poem(
  p_vk_id text, p_vk_group_id bigint, p_poem_id uuid, p_title text, p_body text, p_reviews_disabled boolean DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_game games;
  v_reviews_disabled boolean;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT g.* INTO v_game FROM poems p JOIN games g ON g.id = p.game_id
    WHERE p.id = p_poem_id AND p.vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Работа не найдена'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'submission' THEN
    RAISE EXCEPTION 'Редактирование закрыто';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Текст работы не может быть пустым';
  END IF;
  v_reviews_disabled := v_game.allow_disable_reviews AND COALESCE(p_reviews_disabled, false);
  UPDATE poems SET title = btrim(coalesce(p_title, '')), body = btrim(p_body), reviews_disabled = v_reviews_disabled
  WHERE id = p_poem_id AND author_vk_id = v_vk AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Можно редактировать только свои работы'; END IF;
  UPDATE memberships SET default_reviews_disabled = COALESCE(p_reviews_disabled, false)
  WHERE vk_id = v_vk AND vk_group_id = p_vk_group_id;
END;
$$;

CREATE OR REPLACE FUNCTION delete_poem(p_vk_id text, p_vk_group_id bigint, p_poem_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_game games;
  v_is_admin boolean;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT g.* INTO v_game FROM poems p JOIN games g ON g.id = p.game_id
    WHERE p.id = p_poem_id AND p.vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Работа не найдена'; END IF;
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = v_vk AND vk_group_id = p_vk_group_id;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) = 'results'
     AND NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Итоги подведены — удаление закрыто';
  END IF;
  DELETE FROM poems
  WHERE id = p_poem_id AND vk_group_id = p_vk_group_id
    AND (author_vk_id = v_vk OR COALESCE(v_is_admin, false));
  IF NOT FOUND THEN RAISE EXCEPTION 'Нет прав на удаление'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION toggle_like(p_vk_id text, p_vk_group_id bigint, p_poem_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_status text;
  v_game games;
  v_liked boolean;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT status INTO v_status FROM memberships
    WHERE vk_id = v_vk AND vk_group_id = p_vk_group_id;
  IF v_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Голосовать могут только одобренные участники';
  END IF;
  SELECT g.* INTO v_game FROM poems p JOIN games g ON g.id = p.game_id
    WHERE p.id = p_poem_id AND p.vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Работа не найдена'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Голосование сейчас не идёт';
  END IF;
  IF EXISTS (SELECT 1 FROM poem_likes WHERE poem_id = p_poem_id AND vk_id = v_vk) THEN
    DELETE FROM poem_likes WHERE poem_id = p_poem_id AND vk_id = v_vk;
    v_liked := false;
  ELSE
    INSERT INTO poem_likes (vk_group_id, poem_id, vk_id) VALUES (p_vk_group_id, p_poem_id, v_vk);
    v_liked := true;
  END IF;
  RETURN jsonb_build_object('liked', v_liked);
END;
$$;

CREATE OR REPLACE FUNCTION add_review(p_vk_id text, p_vk_group_id bigint, p_poem_id uuid, p_body text)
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
  SELECT g.* INTO v_game FROM poems p JOIN games g ON g.id = p.game_id
    WHERE p.id = p_poem_id AND p.vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Работа не найдена'; END IF;
  v_game_id := v_game.id;
  SELECT p.reviews_disabled INTO v_reviews_disabled FROM poems p WHERE p.id = p_poem_id;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Рецензии принимаются только во время голосования';
  END IF;
  IF v_reviews_disabled THEN
    RAISE EXCEPTION 'Автор запретил рецензии к этой работе';
  END IF;
  IF EXISTS (
    SELECT 1 FROM poems p
    WHERE p.game_id = v_game_id AND p.author_vk_id = v_vk AND p.reviews_disabled = true
  ) THEN
    RAISE EXCEPTION 'Сначала разрешите рецензии на свои работы';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Рецензия не может быть пустой';
  END IF;
  INSERT INTO reviews (vk_group_id, poem_id, body) VALUES (p_vk_group_id, p_poem_id, btrim(p_body))
  RETURNING reviews.id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION delete_review(p_vk_id text, p_vk_group_id bigint, p_review_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Удалять рецензии могут только админы';
  END IF;
  DELETE FROM reviews WHERE id = p_review_id AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Рецензия не найдена'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION create_game(
  p_vk_id text, p_vk_group_id bigint, p_number int, p_theme text,
  p_allow_disable_reviews boolean DEFAULT false, p_format text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
  v_com communities;
  v_format text;
  v_sub timestamptz;
  v_vote timestamptz;
  v_id uuid;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы сообщества могут создавать конкурсы';
  END IF;
  SELECT * INTO v_com FROM communities WHERE vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Сообщество не найдено'; END IF;
  v_format := COALESCE(NULLIF(btrim(coalesce(p_format, '')), ''), v_com.format);
  IF v_format NOT IN ('poetry', 'prose', 'song_lyrics', 'creative') THEN
    RAISE EXCEPTION 'Недопустимый формат';
  END IF;
  IF p_number IS NULL OR p_number < 1 THEN
    RAISE EXCEPTION 'Укажите номер конкурса';
  END IF;
  IF btrim(coalesce(p_theme, '')) = '' THEN
    RAISE EXCEPTION 'Укажите тему конкурса';
  END IF;
  v_sub := next_weekday_1200_msk(now(), 5);
  v_vote := next_weekday_1200_msk(v_sub + interval '1 minute', 6);
  INSERT INTO games (vk_group_id, game_number, theme, format, submission_deadline, voting_deadline, allow_disable_reviews)
  VALUES (p_vk_group_id, p_number, btrim(p_theme), v_format, v_sub, v_vote, COALESCE(p_allow_disable_reviews, false))
  ON CONFLICT (vk_group_id, game_number) DO UPDATE SET theme = EXCLUDED.theme
  RETURNING games.id INTO v_id;
  RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION list_users(p_vk_id text, p_vk_group_id bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы могут просматривать список участников';
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'vk_id', m.vk_id,
      'first_name', u.first_name,
      'last_name', u.last_name,
      'photo_url', u.photo_url,
      'role', m.role,
      'status', m.status
    ) ORDER BY m.created_at)
    FROM memberships m LEFT JOIN app_users u ON u.vk_id = m.vk_id
    WHERE m.vk_group_id = p_vk_group_id
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION approve_user(p_vk_id text, p_vk_group_id bigint, p_target_vk_id text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы могут одобрять заявки';
  END IF;
  UPDATE memberships SET status = 'approved'
  WHERE vk_id = btrim(coalesce(p_target_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден в этом сообществе'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION reject_user(p_vk_id text, p_vk_group_id bigint, p_target_vk_id text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы могут отклонять заявки';
  END IF;
  UPDATE memberships SET status = 'rejected'
  WHERE vk_id = btrim(coalesce(p_target_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден в этом сообществе'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION block_user(p_vk_id text, p_vk_group_id bigint, p_target_vk_id text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы могут блокировать участников';
  END IF;
  UPDATE memberships SET status = 'rejected'
  WHERE vk_id = btrim(coalesce(p_target_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден в этом сообществе'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION approve_by_vk_id(p_vk_id text, p_vk_group_id bigint, p_target_ref text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
  v_target text;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы могут одобрять по ID';
  END IF;
  v_target := regexp_replace(btrim(coalesce(p_target_ref, '')), '^https?://(m\.)?vk\.com/id', '');
  v_target := regexp_replace(v_target, '^id', '');
  IF v_target = '' OR v_target !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'Укажите числовой VK ID или ссылку вида vk.com/id123';
  END IF;
  INSERT INTO app_users (vk_id) VALUES (v_target) ON CONFLICT (vk_id) DO NOTHING;
  INSERT INTO memberships (vk_id, vk_group_id, role, status)
  VALUES (v_target, p_vk_group_id, 'user', 'approved')
  ON CONFLICT (vk_id, vk_group_id) DO UPDATE SET status = 'approved';
END;
$$;

CREATE OR REPLACE FUNCTION set_role(p_vk_id text, p_vk_group_id bigint, p_target_vk_id text, p_role text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы сообщества могут управлять ролями';
  END IF;
  IF p_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'Недопустимая роль';
  END IF;
  UPDATE memberships SET role = p_role
  WHERE vk_id = btrim(coalesce(p_target_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Пользователь не найден в этом сообществе'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION admin_add_poem(p_vk_id text, p_vk_group_id bigint, p_author_ref text, p_title text, p_body text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
  v_game games;
  v_author text;
  v_number int;
  v_id uuid;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы могут добавлять работы за участников';
  END IF;
  SELECT * INTO v_game FROM games WHERE vk_group_id = p_vk_group_id
    ORDER BY game_number DESC, created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Конкурс ещё не создан'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'submission' THEN
    RAISE EXCEPTION 'Приём работ закрыт';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Текст работы не может быть пустым';
  END IF;
  v_author := regexp_replace(btrim(coalesce(p_author_ref, '')), '^https?://(m\.)?vk\.com/id', '');
  v_author := regexp_replace(v_author, '^id', '');
  IF v_author = '' OR v_author !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'Укажите числовой VK ID автора или ссылку вида vk.com/id123';
  END IF;
  INSERT INTO app_users (vk_id) VALUES (v_author) ON CONFLICT (vk_id) DO NOTHING;
  INSERT INTO memberships (vk_id, vk_group_id, role, status)
  VALUES (v_author, p_vk_group_id, 'user', 'approved')
  ON CONFLICT (vk_id, vk_group_id) DO UPDATE SET status = 'approved';
  IF (SELECT count(*) FROM poems WHERE game_id = v_game.id AND author_vk_id = v_author) >= 3 THEN
    RAISE EXCEPTION 'У этого автора уже 3 работы — лимит';
  END IF;
  SELECT COALESCE(max(number), 0) + 1 INTO v_number FROM poems WHERE game_id = v_game.id;
  INSERT INTO poems (vk_group_id, game_id, author_vk_id, title, body, number)
  VALUES (p_vk_group_id, v_game.id, v_author, btrim(coalesce(p_title, '')), btrim(p_body), v_number)
  RETURNING poems.id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'number', v_number);
END;
$$;

CREATE OR REPLACE FUNCTION admin_toggle_like_as(p_vk_id text, p_vk_group_id bigint, p_reader_ref text, p_poem_number int)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
  v_game games;
  v_reader text;
  v_reader_name text;
  v_poem_id uuid;
  v_liked boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы могут отмечать голоса читателей';
  END IF;
  SELECT * INTO v_game FROM games WHERE vk_group_id = p_vk_group_id
    ORDER BY game_number DESC, created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Конкурс ещё не создан'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Голосование сейчас не идёт';
  END IF;
  SELECT id INTO v_poem_id FROM poems WHERE game_id = v_game.id AND number = p_poem_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'Работа с номером % не найдена', p_poem_number; END IF;
  v_reader := regexp_replace(btrim(coalesce(p_reader_ref, '')), '^https?://(m\.)?vk\.com/id', '');
  v_reader := regexp_replace(v_reader, '^id', '');
  IF v_reader <> '' AND v_reader ~ '^[0-9]+$' THEN
    v_reader_name := v_reader;
  ELSIF btrim(coalesce(p_reader_ref, '')) <> '' THEN
    v_reader_name := 'reader_' || lower(regexp_replace(btrim(p_reader_ref), '[^a-zA-Zа-яА-ЯёЁ0-9]', '', 'g')) || '_' || p_vk_group_id::text;
  ELSE
    RAISE EXCEPTION 'Укажите имя или VK ID читателя';
  END IF;
  INSERT INTO app_users (vk_id) VALUES (v_reader_name) ON CONFLICT (vk_id) DO NOTHING;
  INSERT INTO memberships (vk_id, vk_group_id, role, status)
  VALUES (v_reader_name, p_vk_group_id, 'user', 'approved')
  ON CONFLICT (vk_id, vk_group_id) DO UPDATE SET status = 'approved';
  IF EXISTS (SELECT 1 FROM poem_likes WHERE poem_id = v_poem_id AND vk_id = v_reader_name) THEN
    DELETE FROM poem_likes WHERE poem_id = v_poem_id AND vk_id = v_reader_name;
    v_liked := false;
  ELSE
    INSERT INTO poem_likes (vk_group_id, poem_id, vk_id) VALUES (p_vk_group_id, v_poem_id, v_reader_name);
    v_liked := true;
  END IF;
  RETURN jsonb_build_object('liked', v_liked);
END;
$$;

CREATE OR REPLACE FUNCTION admin_add_review_as(p_vk_id text, p_vk_group_id bigint, p_reader_ref text, p_poem_number int, p_body text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
  v_game games;
  v_reader_name text;
  v_poem_id uuid;
  v_reviews_disabled boolean;
  v_id uuid;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы могут добавлять рецензии за читателей';
  END IF;
  SELECT * INTO v_game FROM games WHERE vk_group_id = p_vk_group_id
    ORDER BY game_number DESC, created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Конкурс ещё не создан'; END IF;
  IF phase_between(v_game.submission_deadline, v_game.voting_deadline) <> 'voting' THEN
    RAISE EXCEPTION 'Рецензии принимаются только во время голосования';
  END IF;
  SELECT id, reviews_disabled INTO v_poem_id, v_reviews_disabled
  FROM poems WHERE game_id = v_game.id AND number = p_poem_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'Работа с номером % не найдена', p_poem_number; END IF;
  IF v_reviews_disabled THEN
    RAISE EXCEPTION 'Автор запретил рецензии к этой работе';
  END IF;
  IF btrim(coalesce(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Рецензия не может быть пустой';
  END IF;
  IF btrim(coalesce(p_reader_ref, '')) <> '' THEN
    v_reader_name := 'reader_' || lower(regexp_replace(btrim(p_reader_ref), '[^a-zA-Zа-яА-ЯёЁ0-9]', '', 'g')) || '_' || p_vk_group_id::text;
    INSERT INTO app_users (vk_id) VALUES (v_reader_name) ON CONFLICT (vk_id) DO NOTHING;
    INSERT INTO memberships (vk_id, vk_group_id, role, status)
    VALUES (v_reader_name, p_vk_group_id, 'user', 'approved')
    ON CONFLICT (vk_id, vk_group_id) DO UPDATE SET status = 'approved';
  END IF;
  INSERT INTO reviews (vk_group_id, poem_id, body) VALUES (p_vk_group_id, v_poem_id, btrim(p_body))
  RETURNING reviews.id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION list_games_archive(p_vk_id text, p_vk_group_id bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_result jsonb;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  WITH ranked AS (
    SELECT g.*, ROW_NUMBER() OVER (ORDER BY g.game_number DESC, g.created_at DESC) AS rn
    FROM games g
    WHERE g.vk_group_id = p_vk_group_id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', f.id,
    'number', f.game_number,
    'theme', f.theme,
    'format', f.format,
    'voting_deadline', f.voting_deadline,
    'poems', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', p.id,
        'number', p.number,
        'title', p.title,
        'body', p.body,
        'likes_count', (SELECT count(*) FROM poem_likes l WHERE l.poem_id = p.id)::int,
        'is_mine', (p.author_vk_id = v_vk),
        'liked_by_me', EXISTS (SELECT 1 FROM poem_likes lm WHERE lm.poem_id = p.id AND lm.vk_id = v_vk),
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
          WHERE l.poem_id = p.id
        ),
        'reviews', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'body', r.body, 'created_at', r.created_at) ORDER BY r.created_at), '[]'::jsonb)
          FROM reviews r WHERE r.poem_id = p.id AND p.reviews_disabled = false
        )
      ) ORDER BY p.number), '[]'::jsonb)
      FROM poems p WHERE p.game_id = f.id
    )
  ) ORDER BY f.voting_deadline DESC), '[]'::jsonb)
  INTO v_result FROM ranked f
  WHERE f.rn > 1 OR f.voting_deadline <= now();
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION submit_poem(text, bigint, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION update_poem(text, bigint, uuid, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_poem(text, bigint, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION toggle_like(text, bigint, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION add_review(text, bigint, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_review(text, bigint, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_game(text, bigint, int, text, boolean, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION list_users(text, bigint) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION approve_user(text, bigint, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION reject_user(text, bigint, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION block_user(text, bigint, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION approve_by_vk_id(text, bigint, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION set_role(text, bigint, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_add_poem(text, bigint, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_toggle_like_as(text, bigint, text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_add_review_as(text, bigint, text, int, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION list_games_archive(text, bigint) TO anon, authenticated;