/*
# Talent Tournament: multi-tenant RPC functions (core)

1. Purpose
- All business logic for the multi-tenant "Турнир талантов" app. Every function
  takes p_vk_group_id and strictly scopes reads/writes to that community.

2. Functions in this migration
- ensure_membership(p_vk_id, p_vk_group_id, p_is_group_admin): creates the community
  row if missing, creates/updates the caller's membership; VK group admins get
  role='admin' + approved automatically.
- register_or_login: upserts the VK user profile.
- get_community_settings / save_community_settings: community format, access mode,
  chat link; saves are admin-only.
- get_app_state(p_vk_id, p_vk_group_id): current game + phase + me_status +
  is_admin + default_reviews_disabled + users_summary (admins) + poems with likes
  and reviews; voter lists and authors hidden until the results phase.

3. Security
- All SECURITY DEFINER with pinned search_path; admin checks inside functions.
- Base tables remain locked (RLS on, no policies, no grants).
- EXECUTE granted to anon, authenticated for app-facing functions.

4. Notes
- Non-destructive; CREATE OR REPLACE only.
- Group 0 is the test community (app opened outside a group).
*/

CREATE OR REPLACE FUNCTION ensure_membership(
  p_vk_id text, p_vk_group_id bigint, p_is_group_admin boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_status text;
BEGIN
  IF p_vk_group_id IS NULL OR p_vk_group_id < 0 THEN
    RAISE EXCEPTION 'Некорректный ID сообщества';
  END IF;
  INSERT INTO communities (vk_group_id) VALUES (p_vk_group_id)
  ON CONFLICT (vk_group_id) DO NOTHING;
  SELECT role, status INTO v_role, v_status FROM memberships
    WHERE vk_id = p_vk_id AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN
    v_role := CASE WHEN p_is_group_admin THEN 'admin' ELSE 'user' END;
    v_status := CASE WHEN p_is_group_admin THEN 'approved' ELSE 'pending' END;
    INSERT INTO memberships (vk_id, vk_group_id, role, status)
    VALUES (p_vk_id, p_vk_group_id, v_role, v_status);
  ELSIF p_is_group_admin AND v_role <> 'admin' THEN
    UPDATE memberships SET role = 'admin', status = 'approved'
    WHERE vk_id = p_vk_id AND vk_group_id = p_vk_group_id;
    v_role := 'admin';
    v_status := 'approved';
  END IF;
  RETURN jsonb_build_object('role', v_role, 'status', v_status);
END;
$$;

CREATE OR REPLACE FUNCTION register_or_login(
  p_vk_id text, p_first_name text DEFAULT '', p_last_name text DEFAULT '', p_photo_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  IF v_vk = '' THEN
    RAISE EXCEPTION 'Укажите ID пользователя';
  END IF;
  INSERT INTO app_users (vk_id, first_name, last_name, photo_url)
  VALUES (v_vk, btrim(coalesce(p_first_name, '')), btrim(coalesce(p_last_name, '')), p_photo_url)
  ON CONFLICT (vk_id) DO UPDATE SET
    first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    photo_url = COALESCE(EXCLUDED.photo_url, app_users.photo_url);
  RETURN jsonb_build_object('vk_id', v_vk);
END;
$$;

CREATE OR REPLACE FUNCTION get_community_settings(p_vk_id text, p_vk_group_id bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_com communities;
  v_role text;
BEGIN
  SELECT * INTO v_com FROM communities WHERE vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('exists', false);
  END IF;
  SELECT role INTO v_role FROM memberships WHERE vk_id = p_vk_id AND vk_group_id = p_vk_group_id;
  RETURN jsonb_build_object(
    'exists', true,
    'vk_group_id', v_com.vk_group_id,
    'format', v_com.format,
    'access_mode', v_com.access_mode,
    'chat_url', v_com.chat_url,
    'initialized', v_com.initialized,
    'is_admin', COALESCE(v_role = 'admin', false)
  );
END;
$$;

CREATE OR REPLACE FUNCTION save_community_settings(
  p_vk_id text, p_vk_group_id bigint, p_format text, p_access_mode text, p_chat_url text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = p_vk_id AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы сообщества могут менять настройки';
  END IF;
  IF p_format NOT IN ('poetry', 'prose', 'song_lyrics', 'creative') THEN
    RAISE EXCEPTION 'Недопустимый формат';
  END IF;
  IF p_access_mode NOT IN ('open', 'closed') THEN
    RAISE EXCEPTION 'Недопустимый режим доступа';
  END IF;
  INSERT INTO communities (vk_group_id, format, access_mode, chat_url, initialized)
  VALUES (p_vk_group_id, p_format, p_access_mode, btrim(coalesce(p_chat_url, '')), true)
  ON CONFLICT (vk_group_id) DO UPDATE SET
    format = EXCLUDED.format,
    access_mode = EXCLUDED.access_mode,
    chat_url = EXCLUDED.chat_url,
    initialized = true;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION get_app_state(p_vk_id text, p_vk_group_id bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_me memberships;
  v_com communities;
  v_game games;
  v_phase text;
  v_is_results boolean;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  SELECT * INTO v_com FROM communities WHERE vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'community', NULL, 'game', NULL, 'phase', 'no_game', 'poems', '[]'::jsonb,
      'me_status', NULL, 'is_admin', false, 'default_reviews_disabled', false,
      'users_summary', NULL, 'community_exists', false
    );
  END IF;
  SELECT * INTO v_me FROM memberships WHERE vk_id = v_vk AND vk_group_id = p_vk_group_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'community', jsonb_build_object(
        'vk_group_id', v_com.vk_group_id, 'format', v_com.format,
        'access_mode', v_com.access_mode, 'chat_url', v_com.chat_url,
        'initialized', v_com.initialized
      ),
      'game', NULL, 'phase', 'no_game', 'poems', '[]'::jsonb,
      'me_status', NULL, 'is_admin', false, 'default_reviews_disabled', false,
      'users_summary', NULL, 'community_exists', true
    );
  END IF;

  SELECT * INTO v_game FROM games
    WHERE vk_group_id = p_vk_group_id
    ORDER BY game_number DESC, created_at DESC
    LIMIT 1;
  IF v_game.id IS NULL THEN
    v_phase := 'no_game';
    v_is_results := false;
  ELSE
    v_phase := phase_between(v_game.submission_deadline, v_game.voting_deadline);
    v_is_results := (v_phase = 'results');
  END IF;

  RETURN jsonb_build_object(
    'community', jsonb_build_object(
      'vk_group_id', v_com.vk_group_id,
      'format', v_com.format,
      'access_mode', v_com.access_mode,
      'chat_url', v_com.chat_url,
      'initialized', v_com.initialized
    ),
    'game', CASE WHEN v_game.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_game.id,
      'number', v_game.game_number,
      'theme', v_game.theme,
      'format', v_game.format,
      'submission_deadline', v_game.submission_deadline,
      'voting_deadline', v_game.voting_deadline,
      'allow_disable_reviews', v_game.allow_disable_reviews
    ) END,
    'phase', v_phase,
    'me_status', v_me.status,
    'is_admin', (v_me.role = 'admin'),
    'default_reviews_disabled', v_me.default_reviews_disabled,
    'users_summary', CASE WHEN v_me.role = 'admin' THEN (
      SELECT jsonb_build_object(
        'pending', count(*) FILTER (WHERE status = 'pending'),
        'approved', count(*) FILTER (WHERE status = 'approved')
      ) FROM memberships WHERE vk_group_id = p_vk_group_id
    ) ELSE NULL END,
    'poems', CASE WHEN v_game.id IS NULL THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'number', p.number,
        'title', p.title,
        'body', p.body,
        'created_at', p.created_at,
        'likes_count', (SELECT count(*) FROM poem_likes l WHERE l.poem_id = p.id)::int,
        'liked_by_me', EXISTS (SELECT 1 FROM poem_likes l WHERE l.poem_id = p.id AND l.vk_id = v_vk),
        'is_mine', (p.author_vk_id = v_vk),
        'reviews_disabled', p.reviews_disabled,
        'author', CASE WHEN v_is_results THEN (
          SELECT jsonb_build_object('vk_id', u.vk_id, 'first_name', u.first_name, 'last_name', u.last_name, 'photo_url', u.photo_url)
          FROM app_users u WHERE u.vk_id = p.author_vk_id
        ) ELSE NULL END,
        'liked_by', CASE WHEN v_is_results THEN (
          SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'vk_id', l.vk_id, 'first_name', lu.first_name, 'last_name', lu.last_name, 'photo_url', lu.photo_url
          ) ORDER BY l.created_at), '[]'::jsonb)
          FROM poem_likes l
          JOIN app_users lu ON lu.vk_id = l.vk_id
          WHERE l.poem_id = p.id
        ) ELSE '[]'::jsonb END,
        'reviews', CASE WHEN p.reviews_disabled THEN '[]'::jsonb ELSE (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'body', r.body, 'created_at', r.created_at) ORDER BY r.created_at), '[]'::jsonb)
          FROM reviews r WHERE r.poem_id = p.id
        ) END
      ) ORDER BY p.number)
      FROM poems p WHERE p.game_id = v_game.id
    ), '[]'::jsonb) END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION ensure_membership(text, bigint, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION register_or_login(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_community_settings(text, bigint) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION save_community_settings(text, bigint, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_app_state(text, bigint) TO anon, authenticated;