import type { Game, Poem, Phase } from './types';

export interface Winners {
  place: number;
  likes: number;
  poems: Poem[];
}

export function computeWinners(poems: Poem[]): Winners[] {
  const withAuthors = poems.filter((p) => p.author && p.likes_count > 0);
  const counts = [...new Set(withAuthors.map((p) => p.likes_count))].sort((a, b) => b - a);
  const winners: Winners[] = [];
  for (let i = 0; i < Math.min(3, counts.length); i++) {
    winners.push({
      place: i + 1,
      likes: counts[i],
      poems: withAuthors.filter((p) => p.likes_count === counts[i]),
    });
  }
  return winners;
}

export function placeByPoemId(poems: Poem[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const w of computeWinners(poems)) {
    for (const p of w.poems) map.set(p.id, w.place);
  }
  return map;
}

export function medalForPlace(place: number): string {
  if (place === 1) return '🥇';
  if (place === 2) return '🥈';
  return '🥉';
}

export function buildShareText(place: number, poem: Poem, gameNumber: number, format?: string): string {
  const medal = medalForPlace(place);
  const lines = [`${medal} ${place} место в конкурсе «Турнир талантов» (Выпуск №${gameNumber})!`];
  if (poem.title) lines.push('', poem.title);
  lines.push('', poem.body);
  return lines.join('\n');
}

export function phaseOfGame(game: Game, nowMs: number): Phase {
  const sub = new Date(game.submission_deadline).getTime();
  const vote = new Date(game.voting_deadline).getTime();
  if (nowMs >= vote) return 'results';
  if (nowMs >= sub) return 'voting';
  return 'submission';
}

const mskDateTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  day: 'numeric',
  month: 'long',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatMsk(iso: string): string {
  return mskDateTime.format(new Date(iso));
}

export function formatCountdown(msLeft: number): string {
  if (msLeft <= 0) return '00:00:00';
  const total = Math.floor(msLeft / 1000);
  const days = Math.floor(total / 86400);
  const hours = String(Math.floor((total % 86400) / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  if (days > 0) return `${days} д ${hours}:${minutes}:${seconds}`;
  return `${hours}:${minutes}:${seconds}`;
}

export const PHASE_LABELS: Record<Phase, string> = {
  no_game: 'Ожидание конкурса',
  submission: 'Приём работ',
  voting: 'Голосование',
  results: 'Итоги',
};
