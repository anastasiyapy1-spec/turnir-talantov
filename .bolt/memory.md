# Project memory

## Product intent & audience

- Приложение «Творческие будни» — poetry contest/game platform (VK Mini Apps, mobile web) where participants submit poems and judges/admins evaluate them.
- Users have roles: Участник (Participant), Админ (Admin), Главный админ (Chief Admin).
- Games run in phases (submission → voting → «Итоги»/results); poems shown anonymously (№1, №2, …) until final stage.
- Existing data (games, poems, participants, votes) must be preserved across migrations/changes.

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
  - «Создать новую игру»: creation form (reviews-disable checkbox checked by default) plus invitation block for active/just-created game: primary «Отправить приглашение в чат» button (VK Bridge `VKWebAppShare` with pre-filled text; clipboard fallback + «Текст скопирован» toast) and compact secondary «Скопировать текст» icon button.
  - «Участники и администраторы»: counters line «Всего одобрено: X · Вошли в игру: Y · Ожидают входа: Z», approve by VK ID, join requests, admin rights management.
- **Игры archive**: last completed game expanded by default; opening any archived game renders full poem card list below the header and share buttons. Each archive card: prize frame + 🥇/🥈/🥉 badge for winners, poem number, title, full text, clickable author name (→ author collection), final like count, «Кто проголосовал (N)» with supporters list, all reviews.
- Shared feed: numbered anonymous poem entries; ~20s polling + manual «Обновить ленту» button.
- User list cards: stacked two-row layout — avatar + full name + VK ID without truncation; wrapping action buttons below.
- Like/vote display: during «Голосование» total counts hidden from everyone; heart shows only personal state («Голосовать» vs red «Ваш голос»). At «Итоги»/archive: exact total (incl. reader votes) as badge + «Кто проголосовал (N)» with names/avatars.
- Prize frames: gold/silver/bronze border + glow + gradient + badge; ties all get the frame; «Поделиться результатом» (Итоги only, author + admins) via `VKWebAppShowWallPostBox`, clipboard fallback, no app link, no gendered wording.
- Mutual review ban: disabled input, no explanatory plaques; likes stay enabled.
- «Мой сборник»: personal collection (all poems by VK ID, newest games first) with header «Стихов: X • Призовых мест: Y • Всего голосов: Z»; cards with game number/topic, final votes, prize badge, reviews; unfinished-game poems visible only to author («В текущей игре (скрыто от других до итогов)»); «Скопировать весь сборник» export; author names clickable in «Итоги»/archive → author collection view (completed games only); shared collection component.

## Decisions, constraints & rationale

- UI restructuring done without touching game logic, DB, or existing records; «Мой сборник» built on existing queries, no schema changes.
- Archive poem rendering: Supabase query confirmed loading all poems by `game_id` with votes and reviews — archive visibility issue was UI-only (default-expanded last game fixed).
- Text formatting standard for all generated/copied texts («Отправить пост», «Сборник для голосования», «Скопировать весь сборник»): blank line between last poem line and author signature (`И. Фамилия`); poems separated by `✨ ⭐ ✨` with blank lines around it — black line `━━━━━━━━━━━━━━` fully removed.
- Invitation chat-share built on VK Bridge `VKWebAppShare` with clipboard fallback; invitation generator requires full game object (incl. `submission_deadline`).
- Review-disable checkbox defaults checked for new games only; persisted per-user profile.
- `get_app_state` returns all poems regardless of viewer role; mutual review ban enforced server-side; like-count hiding during voting is display-only.
- Prize/share system without DB changes: places from existing vote counts (ties share rank), same rank logic for collection badges.
- Anonymity: current unfinished-game poems appear in author collections only for their author.
- Migrations must be non-destructive; Supabase backend.

## Open questions & assumptions

- Anonymous poem numbering assumed stable across clients between refreshes.
- Polling (20s) may need realtime (websockets) at scale.
- «Вошли в игру» / «Ожидают входа» classification rule may need refinement.
- Tie rank calculation assumed consistent across feed, archive, collection badges; unverified in production.
- Author collections assume VK ID matching reliably aggregates poems across games.
- `VKWebAppShare` availability varies by client/browser; fallback covers this but UX in odd cases unverified.
- Authoritative global instructions live in `.bolt/prompt`; see there for non-negotiable design/tooling rules.