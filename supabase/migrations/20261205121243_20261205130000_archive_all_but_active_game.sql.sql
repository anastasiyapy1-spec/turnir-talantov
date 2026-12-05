/*
# Archive shows all games except the active one

1. Purpose
- The archive must list EVERY game except the single most recent game while
  that game is still running — regardless of any status the previous games
  were left in. Previously a game was hidden whenever its voting_deadline was
  still in the future, which could wrongly hide a finished/superseded game.
  Now only the newest game (highest number) is hidden while it is active;
  every other game always appears.

2. Modified functions (no tables or columns changed; no data touched)
- `list_games_archive(text)`:
  - Game filter changed from "voting_deadline <= now()" to
    "all games except rank-1 newest game unless that newest one has finished
    (voting_deadline <= now())".
  - Poem payload unchanged: full poem list with author, likes_count,
    is_mine, liked_by_me, liked_by (voters) and all reviews, so prize places
    can be computed exactly like the "Итоги" screen.

3. Security
- Function stays SECURITY DEFINER with fixed search_path; EXECUTE grants
  re-granted for completeness. No RLS changes.

4. Notes
- Idempotent (CREATE OR REPLACE FUNCTION), non-destructive, read-only.
*/

CREATE OR REPLACE FUNCTION list_games_archive(p_vk_id text)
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
  INTO v_result FROM ranked f
  WHERE f.rn > 1 OR f.voting_deadline <= now();
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION list_games_archive(text) TO anon, authenticated;
