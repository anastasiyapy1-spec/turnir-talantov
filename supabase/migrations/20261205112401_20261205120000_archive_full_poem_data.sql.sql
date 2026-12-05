/*
# Full poem data in games archive

1. Purpose
- Make every finished game in the archive render exactly like the "Итоги" screen:
  authors, prize frames, total likes, voter list ("Кто проголосовал"),
  reviews, plus the author/admin "Поделиться результатом" button and the
  personal "liked_by_me" flag.

2. Modified functions (no tables or columns are changed; no data is touched)
- `list_games_archive(text)`: each poem in the returned JSON now also includes
  - `is_mine` (boolean): true when the poem's author is the requesting user,
    so the author (and admins) can share their result from the archive.
  - `liked_by_me` (boolean): true when the requesting user liked the poem,
    so their own vote state is preserved in the archive view.

3. Security
- Function stays SECURITY DEFINER with a fixed search_path.
- Existing EXECUTE grants for anon/authenticated remain valid; re-granted
  for completeness. No RLS or privilege changes.

4. Notes
- Idempotent: CREATE OR REPLACE FUNCTION only. Safe to re-run.
- Non-destructive: reads only; no rows are inserted, updated or deleted.
*/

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

GRANT EXECUTE ON FUNCTION list_games_archive(text) TO anon, authenticated;
