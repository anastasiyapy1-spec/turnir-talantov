/*
# Group subscriptions: plans, trial, paywall for game creation

1. Purpose
- Commercial module for the multi-tenant "Турнир талантов": each VK community
  (vk_group_id) gets one free trial game; further games require an active paid
  plan ('club' or 'premium'). Regular participants and readers are never gated.

2. New table
- `group_subscriptions`:
  - `vk_group_id` (bigint, unique) — the community.
  - `plan` ('free_trial' | 'club' | 'premium', default 'free_trial').
  - `expires_at` (timestamptz, nullable) — paid plan expiry.
  - `games_created` (int, default 0) — total games created by the community.
  - `updated_at` (timestamptz, default now()).

3. New functions
- `get_subscription_state(p_vk_id, p_vk_group_id)`: admin-only view of plan,
  expiry, games_created, and can_create_game (trial unused OR paid plan active).
- `apply_promocode(p_vk_id, p_vk_group_id, p_code)`: admin-only; demo codes
  'TALENT30' (Клубный 30 дней) and 'FEST30' (Фестиваль 30 дней).
- `activate_test_subscription(p_vk_id, p_vk_group_id)`: owner test mode — only
  allowed for test group 0; activates Фестиваль for 30 days.
- `create_game` (modified): before inserting, checks the subscription state and
  raises 'SUBSCRIPTION_REQUIRED: …' when the trial is used and no paid plan is
  active; on success increments games_created.

4. Security
- RLS enabled, no policies, no grants on the table (access only via SECURITY
  DEFINER functions). EXECUTE on new functions granted to anon, authenticated.

5. Notes
- Non-destructive: CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE FUNCTION.
- Trial = games_created < 1 regardless of plan row; paid = plan in
  ('club','premium') AND (expires_at IS NULL OR expires_at > now()).
*/

CREATE TABLE IF NOT EXISTS group_subscriptions (
  vk_group_id   bigint NOT NULL UNIQUE,
  plan          text NOT NULL DEFAULT 'free_trial'
                CHECK (plan IN ('free_trial', 'club', 'premium')),
  expires_at    timestamptz,
  games_created int NOT NULL DEFAULT 0,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE group_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION get_subscription_state(p_vk_id text, p_vk_group_id bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
  v_row group_subscriptions;
  v_paid boolean;
  v_can boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы сообщества могут просматривать подписку';
  END IF;
  SELECT * INTO v_row FROM group_subscriptions WHERE vk_group_id = p_vk_group_id;
  v_paid := FOUND
    AND v_row.plan IN ('club', 'premium')
    AND (v_row.expires_at IS NULL OR v_row.expires_at > now());
  v_can := COALESCE(v_row.games_created, 0) < 1 OR v_paid;
  RETURN jsonb_build_object(
    'plan', COALESCE(v_row.plan, 'free_trial'),
    'expires_at', COALESCE(v_row.expires_at, NULL),
    'games_created', COALESCE(v_row.games_created, 0),
    'is_paid_active', v_paid,
    'can_create_game', v_can
  );
END;
$$;

CREATE OR REPLACE FUNCTION apply_promocode(p_vk_id text, p_vk_group_id bigint, p_code text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
  v_code text;
  v_plan text;
  v_days int;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы сообщества могут активировать промокод';
  END IF;
  v_code := upper(btrim(coalesce(p_code, '')));
  CASE v_code
    WHEN 'TALENT30' THEN v_plan := 'club'; v_days := 30;
    WHEN 'FEST30' THEN v_plan := 'premium'; v_days := 30;
    ELSE RAISE EXCEPTION 'Промокод не найден или недействителен';
  END CASE;
  INSERT INTO group_subscriptions (vk_group_id, plan, expires_at, updated_at)
  VALUES (p_vk_group_id, v_plan, now() + (v_days || ' days')::interval, now())
  ON CONFLICT (vk_group_id) DO UPDATE SET
    plan = EXCLUDED.plan,
    expires_at = EXCLUDED.expires_at,
    updated_at = now();
  RETURN jsonb_build_object('plan', v_plan, 'expires_at', now() + (v_days || ' days')::interval);
END;
$$;

CREATE OR REPLACE FUNCTION activate_test_subscription(p_vk_id text, p_vk_group_id bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  IF p_vk_group_id <> 0 THEN
    RAISE EXCEPTION 'Тестовая активация доступна только в тестовом режиме (группа 0)';
  END IF;
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы сообщества могут активировать подписку';
  END IF;
  INSERT INTO group_subscriptions (vk_group_id, plan, expires_at, updated_at)
  VALUES (p_vk_group_id, 'premium', now() + interval '30 days', now())
  ON CONFLICT (vk_group_id) DO UPDATE SET
    plan = 'premium',
    expires_at = now() + interval '30 days',
    updated_at = now();
  RETURN jsonb_build_object('plan', 'premium', 'expires_at', now() + interval '30 days');
END;
$$;

-- create_game: enforce subscription paywall and count created games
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
  v_sub_row group_subscriptions;
  v_paid boolean;
  v_can boolean;
BEGIN
  SELECT (role = 'admin') INTO v_is_admin FROM memberships
    WHERE vk_id = btrim(coalesce(p_vk_id, '')) AND vk_group_id = p_vk_group_id;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Только админы сообщества могут создавать конкурсы';
  END IF;

  SELECT * INTO v_sub_row FROM group_subscriptions WHERE vk_group_id = p_vk_group_id;
  v_paid := FOUND
    AND v_sub_row.plan IN ('club', 'premium')
    AND (v_sub_row.expires_at IS NULL OR v_sub_row.expires_at > now());
  v_can := COALESCE(v_sub_row.games_created, 0) < 1 OR v_paid;
  IF NOT v_can THEN
    RAISE EXCEPTION 'SUBSCRIPTION_REQUIRED: Бесплатный пробный выпуск уже использован. Оформите подписку, чтобы создавать новые выпуски.';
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

  INSERT INTO group_subscriptions (vk_group_id, games_created, updated_at)
  VALUES (p_vk_group_id, 1, now())
  ON CONFLICT (vk_group_id) DO UPDATE SET
    games_created = group_subscriptions.games_created + 1,
    updated_at = now();

  RETURN jsonb_build_object('id', v_id);
END;
$$;

GRANT EXECUTE ON FUNCTION get_subscription_state(text, bigint) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION apply_promocode(text, bigint, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION activate_test_subscription(text, bigint) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_game(text, bigint, int, text, boolean, text) TO anon, authenticated;