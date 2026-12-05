/*
# Talent Tournament: multi-tenant schema for VK community contests

1. Purpose
- Rebrand the app as "Турнир талантов" and make it a universal commercial service:
  one app instance hosts independent contests for any VK community, keyed by
  `vk_group_id` (bigint). Each community sees only its own games, works, votes,
  reviews and members. Group 0 is the test community (app opened outside a group).

2. New tables (all created fresh; database had no tables)
- `app_users`: VK user profile (vk_id unique, first/last name, photo).
- `communities`: per-community settings (vk_group_id unique, format
  'poetry'|'prose'|'song_lyrics'|'creative', access_mode 'open'|'closed',
  chat_url, initialized flag).
- `memberships`: per-community participation (vk_id + vk_group_id unique pair,
  role 'user'|'admin', status 'pending'|'approved'|'rejected',
  default_reviews_disabled preference).
- `games`: contests per community (vk_group_id, game_number unique per group,
  theme, submission/voting deadlines, allow_disable_reviews, format).
- `poems`: works per game (vk_group_id, author_vk_id, number per game,
  reviews_disabled flag).
- `poem_likes`: votes (poem_id + vk_id unique).
- `reviews`: anonymous reviews (poem_id, body).

3. Security
- RLS enabled on every table; no policies grant direct client access — the app
  works only through SECURITY DEFINER functions that enforce tenancy by vk_group_id.
- No grants on base tables to anon/authenticated.
- Helper functions phase_between / next_weekday_1200_msk are STABLE with pinned
  search_path, EXECUTE revoked from PUBLIC.

4. Notes
- Non-destructive: CREATE TABLE IF NOT EXISTS, safe to re-run.
- game_number is unique per community (unique index on (vk_group_id, game_number)).
- poem numbers are unique per game.
*/

-- ============ helpers ============

CREATE OR REPLACE FUNCTION phase_between(p_sub timestamptz, p_vote timestamptz)
RETURNS text
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE
    WHEN now() >= p_vote THEN 'results'
    WHEN now() >= p_sub THEN 'voting'
    ELSE 'submission'
  END;
$$;

CREATE OR REPLACE FUNCTION next_weekday_1200_msk(p_from timestamptz, p_weekday int)
RETURNS timestamptz
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  v_date date;
  v_days_ahead int;
BEGIN
  -- Moscow time date (MSK = UTC+3 all year)
  v_date := (p_from + interval '3 hours')::date;
  v_days_ahead := (p_weekday - extract(isodow from v_date)::int + 7) % 7;
  IF v_days_ahead = 0 THEN v_days_ahead := 7; END IF;
  v_date := v_date + v_days_ahead;
  RETURN ((v_date + time '12:00')::timestamp AT TIME ZONE 'Europe/Moscow');
END;
$$;

REVOKE EXECUTE ON FUNCTION phase_between(timestamptz, timestamptz) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION next_weekday_1200_msk(timestamptz, int) FROM PUBLIC;

-- ============ tables ============

CREATE TABLE IF NOT EXISTS app_users (
  vk_id       text PRIMARY KEY,
  first_name  text NOT NULL DEFAULT '',
  last_name   text NOT NULL DEFAULT '',
  photo_url   text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS communities (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vk_group_id  bigint NOT NULL UNIQUE,
  format       text NOT NULL DEFAULT 'poetry'
               CHECK (format IN ('poetry', 'prose', 'song_lyrics', 'creative')),
  access_mode  text NOT NULL DEFAULT 'closed'
               CHECK (access_mode IN ('open', 'closed')),
  chat_url     text NOT NULL DEFAULT '',
  initialized  boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memberships (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vk_id                    text NOT NULL REFERENCES app_users(vk_id),
  vk_group_id              bigint NOT NULL,
  role                     text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  status                   text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  default_reviews_disabled boolean NOT NULL DEFAULT false,
  created_at               timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vk_id, vk_group_id)
);

CREATE TABLE IF NOT EXISTS games (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vk_group_id           bigint NOT NULL,
  game_number           int NOT NULL CHECK (game_number >= 1),
  theme                 text NOT NULL,
  format                text NOT NULL DEFAULT 'poetry'
                        CHECK (format IN ('poetry', 'prose', 'snippets', 'song_lyrics', 'creative')),
  submission_deadline   timestamptz NOT NULL,
  voting_deadline       timestamptz NOT NULL,
  allow_disable_reviews boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vk_group_id, game_number)
);

CREATE TABLE IF NOT EXISTS poems (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vk_group_id      bigint NOT NULL,
  game_id          uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  author_vk_id     text NOT NULL,
  number           int NOT NULL,
  title            text NOT NULL DEFAULT '',
  body             text NOT NULL,
  reviews_disabled boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, number)
);

CREATE TABLE IF NOT EXISTS poem_likes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vk_group_id bigint NOT NULL,
  poem_id    uuid NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  vk_id      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (poem_id, vk_id)
);

CREATE TABLE IF NOT EXISTS reviews (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vk_group_id bigint NOT NULL,
  poem_id    uuid NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_games_group ON games (vk_group_id, game_number DESC);
CREATE INDEX IF NOT EXISTS idx_poems_game ON poems (game_id);
CREATE INDEX IF NOT EXISTS idx_poems_group_author ON poems (vk_group_id, author_vk_id);
CREATE INDEX IF NOT EXISTS idx_likes_poem ON poem_likes (poem_id);
CREATE INDEX IF NOT EXISTS idx_reviews_poem ON reviews (poem_id);
CREATE INDEX IF NOT EXISTS idx_memberships_group ON memberships (vk_group_id, status);

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE games ENABLE ROW LEVEL SECURITY;
ALTER TABLE poems ENABLE ROW LEVEL SECURITY;
ALTER TABLE poem_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;