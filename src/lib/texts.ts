import { computeWinners, formatMsk } from './phase';
import { termsFor } from './terms';
import type { ContestFormat, Poem } from './types';

const POEM_SEPARATOR = ['', '✨ ⭐ ✨', ''].join('\n');

export function buildAnthologyText(
  game: { number: number; theme: string; format?: ContestFormat },
  poems: Poem[]
): string {
  const parts: string[] = [`Турнир талантов — Выпуск №${game.number}`, `Тема: ${game.theme}`];
  for (const p of poems) {
    parts.push(POEM_SEPARATOR);
    parts.push(p.title ? `№${p.number}. ${p.title}` : `№${p.number}`);
    parts.push(p.body);
  }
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
  poems: Poem[]
): string {
  const sorted = [...poems].sort((a, b) => b.likes_count - a.likes_count || a.number - b.number);
  const parts: string[] = [`Итоги ${game.number} выпуска «Турнир талантов»:`];
  for (const p of sorted) {
    parts.push(`${p.number}. ${shortAuthorName(p)} - ${p.likes_count}`);
  }
  return parts.join('\n').trim();
}

export function buildResultsText(
  game: { number: number; theme: string; format?: ContestFormat },
  poems: Poem[]
): string {
  const winners = computeWinners(poems).sort((a, b) => a.place - b.place);
  const parts: string[] = [`Победители ${game.number} выпуска «Турнир талантов»:`, `Тема: «${game.theme}»`];
  for (const w of winners) {
    for (const p of w.poems) {
      parts.push('***');
      if (p.title) parts.push(p.title);
      parts.push(p.body);
      parts.push('');
      parts.push(shortAuthorName(p));
      parts.push('***');
    }
  }
  parts.push(
    [
      'Мы приглашаем авторов присоединиться к нашей дружной команде!',
      'Следите за анонсами новых выпусков конкурса в нашем сообществе.',
      'Принять участие можно в приложении «Турнир талантов».',
    ].join('\n')
  );
  return parts.join('\n').trim();
}

export function buildPersonalCollectionText(
  authorName: string,
  entries: { gameNumber: number; gameTheme: string; poem: Poem }[],
  format: ContestFormat | null
): string {
  const t = termsFor(format);
  const parts: string[] = [`${t.collectionTitle} ${authorName} — Турнир талантов`];
  for (const e of entries) {
    parts.push(POEM_SEPARATOR);
    parts.push(`Выпуск №${e.gameNumber} — Тема: «${e.gameTheme}»`);
    if (e.poem.title) parts.push(e.poem.title);
    parts.push(e.poem.body);
  }
  return parts.join('\n').trim();
}

export interface InvitationExtra {
  communityName?: string;
  organizerName?: string;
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
    `🏆 Приглашаем в ${game.number} выпуск конкурса «Турнир талантов»!`,
  ];

  if (extra?.communityName) {
    lines.push(`Сообщество: ${extra.communityName}`);
  }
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
      'Важно: это детский конкурс — при входе выберите вашего ребёнка из списка группы. От каждого ребёнка могут проголосовать не более 2 представителей семьи (родители, бабушка, опекун), голосовать за работу своего ребёнка нельзя.'
    );
  } else {
    lines.push(`Отправляйте от 1 до ${maxWorks} работ прямо в приложении.`);
  }

  if (appHref) {
    lines.push(`Перейти в конкурс: ${appHref}`);
  }

  return lines.join('\n');
}
