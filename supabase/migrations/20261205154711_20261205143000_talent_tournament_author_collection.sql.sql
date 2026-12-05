/*
# Talent Tournament: author collection function

1. Purpose
- "Мой сборник" / author collections: all works of one author across the
  community's finished contests, plus the current unfinished game's own works
  when the viewer IS the author (hidden from others until results).

2. Function
- get_author_collection(p_vk_id, p_vk_group_id, p_author_vk_id): jsonb with
  "games" array ordered newest first, each { number, theme, finished, poems[] }.

3. Security
- SECURITY DEFINER, pinned search_path; EXECUTE to anon, authenticated.

4. Notes
- Non-destructive; CREATE OR REPLACE only.
- Poems of the unfinished current game are returned only when
  p_author_vk_id = p_vk_id (self view).
*/

CREATE OR REPLACE FUNCTION get_author_collection(p_vk_id text, p_vk_group_id bigint, p_author_vk_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vk text;
  v_author text;
  v_current games;
  v_archive jsonb;
  v_current_json jsonb;
BEGIN
  v_vk := btrim(coalesce(p_vk_id, ''));
  v_author := btrim(coalesce(NULLIF(p_author_vk_id, ''), v_vk));

  SELECT * INTO v_current FROM games WHERE vk_group_id = p_vk_group_id
    ORDER BY game_number DESC, created_at DESC LIMIT 1;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'number', f.game_number,
    'theme', f.theme,
    'finished', true,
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
        'author', (SELECT jsonb_build_object('vk_id', u.vk_id, 'first_name', u.first_name, 'last_name', u.last_name, 'photo_url', u.photo_url)
                   FROM app_users u WHERE u.vk_id = p.author_vk_id),
        'liked_by', '[]'::jsonb,
        'reviews', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'body', r.body, 'created_at', r.created_at) ORDER BY r.created_at), '[]'::jsonb)
          FROM reviews r WHERE r.poem_id = p.id
        )
      ) ORDER BY p.number), '[]'::jsonb)
      FROM poems p WHERE p.game_id = f.id AND p.author_vk_id = v_author
    )
  ) ORDER BY f.voting_deadline DESC), '[]'::jsonb)
  INTO v_archive
  FROM games f
  WHERE f.vk_group_id = p_vk_group_id AND f.voting_deadline <= now();

  v_current_json := '[]'::jsonb;
  IF v_current.id IS NOT NULL AND v_author = v_vk
     AND phase_between(v_current.submission_deadline, v_current.voting_deadline) <> 'results' THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'number', v_current.game_number,
      'theme', v_current.theme,
      'finished', false,
      'poems', (
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', p.id,
          'number', p.number,
          'title', p.title,
          'body', p.body,
          'likes_count', (SELECT count(*) FROM poem_likes l WHERE l.poem_id = p.id)::int,
          'is_mine', true,
          'liked_by_me', EXISTS (SELECT 1 FROM poem_likes lm WHERE lm.poem_id = p.id AND lm.vk_id = v_vk),
          'reviews_disabled', p.reviews_disabled,
          'author', (SELECT jsonb_build_object('vk_id', u.vk_id, 'first_name', u.first_name, 'last_name', u.last_name, 'photo_url', u.photo_url)
                     FROM app_users u WHERE u.vk_id = p.author_vk_id),
          'liked_by', '[]'::jsonb,
          'reviews', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'body', r.body, 'created_at', r.created_at) ORDER BY r.created_at), '[]'::jsonb)
            FROM reviews r WHERE r.poem_id = p.id
          )
        ) ORDER BY p.number), '[]'::jsonb)
        FROM poems p WHERE p.game_id = v_current.id AND p.author_vk_id = v_author
      )
    )), '[]'::jsonb)
    INTO v_current_json;
  END IF;

  RETURN jsonb_build_object('games', (v_archive || v_current_json));
END;
$$;

GRANT EXECUTE ON FUNCTION get_author_collection(text, bigint, text) TO anon, authenticated;