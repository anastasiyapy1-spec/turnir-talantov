import { computeWinners, formatMsk } from './phase';
import { termsFor } from './terms';
import type { ContestFormat, Poem } from './types';

const POEM_SEPARATOR = ['', '✨ ⭐ ✨', ''].join('\n');
const BASE_APP_URL = ['https://vk.ru', 'app54945253'].join('/');

export interface ShareContext {
  communityName?: string;
  organizerName?: string;
  groupId?: number;
}

function buildFooterLinks(groupId?: number, actionLabel = 'Перейти в конкурс'): string {
  const gameUrl = groupId && groupId > 0 ? `${BASE_APP_URL}#group=${groupId}` : BASE_APP_URL;
  return [
    `👉 ${actionLabel}: ${gameUrl}`,
    `🏆 Хотите провести такой же конкурс в своём сообществе или классе? Создать свой турнир: ${BASE_APP_URL}`,
  ].join('\n');
}

export function buildAnthologyText(
  game: { number: number; theme: string; format?: ContestFormat },
  poems: Poem[],
  ctx?: ShareContext
): string {
  const header = ctx?.communityName
    ? `${ctx.communityName} — Сборник выпуска №${game.number}`
    : `Турнир талантов — Сборник выпуска №${game.number}`;
  const parts: string[] = [header, `Тема: «${game.theme}»`];
  for (const p of poems) {
    parts.push(POEM_SEPARATOR);
    parts.push(p.title ? `№${p.number}. ${p.title}` : `№${p.number}`);
    parts.push(p.body);
  }
  parts.push('');
  parts.push(buildFooterLinks(ctx?.groupId, 'Открыть выпуск и проголосовать'));
  return parts.join('\n').trim();
}

function shortAuthorName(p: Poem): string {
  if (!p.author) return '';
  const first = p.author.first_name.trim();
  const last = p.author.last_name.trim();
  if (first && last) return `${first.charAt(0)}. ${last}`;
  return first || last || `id${p.author.vk_id}`;
}

export function buildResultsListText(
  game: { number: number; theme: string; format?: ContestFormat },
  poems: Poem[],
  ctx?: ShareContext
): string {
  const sorted = [...poems].sort((a, b) => b.likes_count - a.likes_count || a.number - b.number);
  const title = ctx?.communityName
    ? `Итоги ${game.number} выпуска конкурса в сообществе «${ctx.communityName}»:`
    : `Итоги ${game.number} выпуска «Турнир талантов»:`;
  const parts: string[] = [title, `Тема: «${game.theme}»`, ''];
  for (const p of sorted) {
    parts.push(`${p.number}. ${shortAuthorName(p)} — ${p.likes_count}`);
  }
  parts.push('');
  parts.push(buildFooterLinks(ctx?.groupId, 'Посмотреть итоги и скачать дипломы'));
  return parts.join('\n').trim();
}

export function buildResultsText(
  game: { number: number; theme: string; format?: ContestFormat },
  poems: Poem[],
  ctx?: ShareContext
): string {
  const winners = computeWinners(poems).sort((a, b) => a.place - b.place);
  const title = ctx?.communityName
    ? `🏆 Победители ${game.number} выпуска конкурса в сообществе «${ctx.communityName}»!`
    : `🏆 Победители ${game.number} выпуска «Турнир талантов»!`;
  const parts: string[] = [title, `Тема: «${game.theme}»`];
  for (const w of winners) {
    parts.push(`\n🥇 ${w.place} место:`);
    for (const p of w.poems) {
      parts.push('***');
      if (p.title) parts.push(p.title);
      parts.push(p.body);
      parts.push('');
      parts.push(shortAuthorName(p));
      parts.push('***');
    }
  }
  parts.push('');
  parts.push('Приглашаем авторов и читателей присоединиться к следующему выпуску!');
  parts.push(buildFooterLinks(ctx?.groupId, 'Войти в игру и скачать дипломы'));
  return parts.join('\n').trim();
}

export function buildPersonalCollectionText(
  authorName: string,
  entries: { gameNumber: number; gameTheme: string; poem: Poem }[],
  format: ContestFormat | null,
  ctx?: ShareContext
): string {
  const t = termsFor(format);
  const parts: string[] = [`${t.collectionTitle}: ${authorName}`];
  if (ctx?.communityName) {
    parts.push(`Сообщество: «${ctx.communityName}»`);
  }
  for (const e of entries) {
    parts.push(POEM_SEPARATOR);
    parts.push(`Выпуск №${e.gameNumber} — Тема: «${e.gameTheme}»`);
    if (e.poem.title) parts.push(e.poem.title);
    parts.push(e.poem.body);
  }
  parts.push('');
  parts.push(buildFooterLinks(ctx?.groupId, 'Перейти в конкурс'));
  return parts.join('\n').trim();
}

export interface InvitationExtra {
  communityName?: string;
  organizerName?: string;
  groupId?: number;
}

export function buildInvitationText(
  game: {
    number: number;
    theme: string;
    submission_deadline: string;
    voting_deadline?: string;
    format?: ContestFormat;
    max_poems_per_author?: number;
    is_kids_contest?: boolean;
  },
  appHref?: string,
  extra?: InvitationExtra
): string {
  const t = termsFor(game.format);
  const maxWorks = game.max_poems_per_author ?? 3;
  const lines: string[] = [
    extra?.communityName
      ? `🏆 В сообществе «${extra.communityName}» стартовал ${game.number} выпуск конкурса!`
      : `🏆 Приглашаем в ${game.number} выпуск конкурса «Турнир талантов»!`,
  ];

  if (extra?.organizerName) {
    lines.push(`Организатор: ${extra.organizerName}`);
  }

  lines.push(`Формат: ${t.formatLabel}`);
  lines.push(`Тема конкурса: «${game.theme}»`);
  lines.push(`Приём работ до ${formatMsk(game.submission_deadline)} МСК.`);
  if (game.voting_deadline) {
    lines.push(`Голосование и подведение итогов до ${formatMsk(game.voting_deadline)} МСК.`);
  }

  if (game.is_kids_contest) {
    lines.push(
      'Важно: это детский конкурс — при входе выберите вашего ребёнка из списка. От каждого ребёнка могут проголосовать не более 2 представителей семьи (родители, бабушка, опекун), голосовать за работу своего ребёнка нельзя.'
    );
  } else {
    lines.push(`Отправляйте от 1 до ${maxWorks} работ прямо в приложении.`);
  }

  lines.push('');
  const gameUrl = appHref || (extra?.groupId && extra.groupId > 0 ? `${BASE_APP_URL}#group=${extra.groupId}` : BASE_APP_URL);
  lines.push(`👉 Участвовать в конкурсе: ${gameUrl}`);
  lines.push(`✨ Создать свой конкурс для сообщества или класса: ${BASE_APP_URL}`);

  return lines.join('\n');
}
