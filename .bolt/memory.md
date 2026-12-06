# Project memory

## Product intent & audience

- Приложение «Творческие будни» — poetry contest/game platform (VK Mini Apps, mobile web) where participants submit poems and judges/admins evaluate them.
- Users have roles: Участник (Participant), Админ (Admin), Главный админ (Chief Admin).
- Games run in phases (submission → voting → «Итоги»/results); poems shown anonymously (№1, №2, …) until final stage.
- Existing data (games, poems, participants, votes) must be preserved across migrations/changes.
- Monetization: subscription system with plans (`free_trial`, `club`, `premium`), promo codes (`TALENT30` → club/30d, `FEST30` → premium/30d), free tier limited to 1 game creation; test activation allowed only for group id 0.

## Brand personality & voice

- Russian-language UI throughout; concise, functional contest-workflow tone.
- Invitation announcements use a friendly club voice with emoji (🖋, ✨) and fixed app link `https://vk.ru/app54929949`.
- Generated texts use light decorative separators (✨ ⭐ ✨) instead of heavy black lines — softer, festive VK-chat aesthetic.

## Visual design & UX direction

- Stack: Vite + React (JSX), Tailwind CSS, Lucide React icons; `@/` alias maps to `src/`.
- Navigation: single horizontal top tab bar — «Текущая игра», «Мой сборник» (book icon), «Архив игр», and for admins «Управление» (gear/wrench icon) with pending-requests counter badge.
- Admin «Текущая игра» screen is a clean reader's view: no admin panels/buttons; only tiny «удалить» moderation label in poem card corner.
- AdminPanel («Управление») is one screen with three collapsible accordions (only one open at a time):
  - «Инструменты текущей игры»: только «Скопировать сборник для голосования» + tools to add poem/reader vote for active game only. «Скопировать итоги»/«Скопировать пост» remain only in archive cards.
  - «Создать новую игру»: creation form (reviews-disable checkbox checked by default) plus invitation block: primary «Отправить приглашение в чат» (VK Bridge `VKWebAppShare`, clipboard fallback + toast) and compact secondary «Скопировать текст».
  - «Участники и администраторы»: counters line «Всего одобрено: X · Вошли в игру: Y · Ожидают входа: Z», approve by VK ID, join requests, admin rights management.
- Игры archive: last completed game expanded by default; archive card: prize frame + 🥇/🥈/🥉 badge for winners, poem number, title, full text, clickable author name (→ author collection), final like count, «Кто проголосовал (N)», all reviews.
- Shared feed: numbered anonymous poem entries; ~20s polling + manual «Обновить ленту» button.
- User list cards: stacked two-row layout — avatar + full name + VK ID without truncation; wrapping action buttons below.
- Like/vote display: during «Голосование» total counts hidden; heart shows only personal state. At «Итоги»/archive: exact total (incl. reader votes) as badge + «Кто проголосовал (N)».
- Prize frames: gold/silver/bronze border + glow + gradient + badge; ties all get the frame; «Поделиться результатом» (Итоги only, author + admins) via `VKWebAppShowWallPostBox`, clipboard fallback.
- Mutual review ban: disabled input, no explanatory plaques; likes stay enabled.
- «Мой сборник»: header «Стихов: X • Призовых мест: Y • Всего голосов: Z»; unfinished-game poems visible only to author («В текущей игре (скрыто от других до итогов)»); «Скопировать весь сборник» export; author names clickable in «Итоги»/archive → author collection view (completed games only).

## Decisions, constraints & rationale

- **External Supabase migration**: user requested a single idempotent SQL script (tables then all functions) to run in their own Supabase SQL Editor instead of Bolt's internal DB. After execution, frontend must be pointed at the external Supabase URL + anon key.
- Actual schema table names differ from user's naming: `communities` (not `settings`), `poem_likes` (not `votes`), plus mandatory `memberships` (per-user-per-community) — all app code and functions are written against these names; `vk_group_id` column present in all tables (multi-community/group-scoped architecture).
- Full function set includes: `ensure_membership`, `register_or_login`, `get_community_settings`, `save_community_settings`, `get_app_state`, `submit_poem`, `update_poem`, `delete_poem`, `toggle_like`, `add_review`, `delete_review`, `create_game`, `list_users`, `approve_user`, `reject_user`, `block_user`, `approve_by_vk_id`, `set_role`, `admin_add_poem`, `admin_toggle_like_as`, `admin_add_review_as`, `list_games_archive`, `get_author_collection`, `get_subscription_state`, `apply_promocode`, `activate_test_subscription` — all SECURITY DEFINER, `search_path = public`, EXECUTE granted to `anon, authenticated`.
- Functions return jsonb with stable shape: poem objects include `id, number, title, body, likes_count, is_mine, liked_by_me, reviews_disabled, author, liked_by, reviews`; archive helper uses `phase_between(submission_deadline, voting_deadline)`.
- UI restructuring done without touching game logic, DB, or existing records; «Мой сборник» built on existing queries, no schema changes.
- Text formatting standard for all generated/copied texts: blank line between last poem line and author signature (`И. Фамилия`); poems separated by `✨ ⭐ ✨` with blank lines around it.
- Review-disable checkbox defaults checked for new games only; persisted per-user profile.
- Mutual review ban enforced server-side; like-count hiding during voting is display-only.
- Prize/share system without DB changes: places from existing vote counts (ties share rank), same rank logic for collection badges.
- Migrations must be non-destructive; Supabase backend.

## Open questions & assumptions

- Anonymous poem numbering assumed stable across clients between refreshes.
- Polling (20s) may need realtime (websockets) at scale.
- Tie rank calculation assumed consistent across feed, archive, collection badges; unverified in production.
- Author collections assume VK ID matching reliably aggregates poems across games.
- `VKWebAppShare` availability varies by client/browser; fallback covers this but UX in odd cases unverified.
- External Supabase migration script executed by user, but connection of frontend (URL/anon key swap) not yet confirmed as tested end-to-end.
- Whether promo codes/plans list is final or will extend beyond `TALENT30`/`FEST30`.
- Authoritative global instructions live in `.bolt/prompt`; see there for non-negotiable design/tooling rules.