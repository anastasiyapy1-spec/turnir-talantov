import { Award, Trophy } from 'lucide-react';
import { useState } from 'react';
import { DiplomasModal } from '@/components/DiplomasModal';
import { computeWinners } from '@/lib/phase';
import type { ArchiveGame, Game, PersonInfo, Poem, SubscriptionPlan } from '@/lib/types';

interface Props {
  poems: Poem[];
  game?: Game | ArchiveGame | null;
  groupTitle?: string;
  organizerName?: string;
  isKidsContest?: boolean;
  effectivePlan?: SubscriptionPlan;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  onOpenAuthor?: (author: PersonInfo) => void;
  onUpgradePlan?: () => void;
  onNotify?: (message: string) => void;
}

const PLACE_STYLES = [
  {
    bg: 'bg-gradient-to-br from-amber-100/90 via-amber-50 to-yellow-100/80 shadow-[0_6px_16px_-4px_rgba(245,158,11,0.35),inset_0_1px_1px_rgba(255,255,255,0.9)]',
    text: 'text-amber-950',
    ring: 'ring-amber-400/70',
    label: '1 место',
  },
  {
    bg: 'bg-gradient-to-br from-slate-200/90 via-slate-50 to-slate-200/70 shadow-[0_6px_16px_-4px_rgba(100,116,139,0.28),inset_0_1px_1px_rgba(255,255,255,0.9)]',
    text: 'text-slate-900',
    ring: 'ring-slate-300/80',
    label: '2 место',
  },
  {
    bg: 'bg-gradient-to-br from-orange-100/90 via-orange-50 to-amber-100/70 shadow-[0_6px_16px_-4px_rgba(234,88,12,0.28),inset_0_1px_1px_rgba(255,255,255,0.9)]',
    text: 'text-orange-950',
    ring: 'ring-orange-300/80',
    label: '3 место',
  },
];

function jumpToPoem(poemId: string) {
  const el = document.getElementById(`poem-card-${poemId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('winner-flash');
  void el.offsetWidth;
  el.classList.add('winner-flash');
  window.setTimeout(() => el.classList.remove('winner-flash'), 1600);
}

function pluralLikes(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'лайк';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'лайка';
  return 'лайков';
}

function resolvePoemAuthorName(p: Poem): string {
  if (!p.author) return `Автор работы №${p.number}`;
  const full = [p.author.first_name, p.author.last_name].filter(Boolean).join(' ').trim();
  return full || `Участник id${p.author.vk_id}`;
}

export function WinnersBlock({
  poems,
  game,
  groupTitle,
  organizerName,
  isKidsContest = false,
  effectivePlan,
  isSuperAdmin,
  onOpenAuthor,
  onNotify,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false);

  const winners = computeWinners(poems);
  if (winners.length === 0) return null;

  const isKids = Boolean(isKidsContest || (game && 'is_kids_contest' in game && game.is_kids_contest));

  const winnerPoemIds = new Set<string>();
  const winnerItems = winners.flatMap((w) =>
    w.poems.map((p) => {
      winnerPoemIds.add(p.id);
      return { place: w.place, likes: w.likes, poem: p, authorName: resolvePoemAuthorName(p) };
    })
  );

  const participantItems = [...poems]
    .filter((p) => !winnerPoemIds.has(p.id))
    .sort((a, b) => b.likes_count - a.likes_count || a.number - b.number)
    .map((p) => ({ place: 0, likes: p.likes_count, poem: p, authorName: resolvePoemAuthorName(p) }));

  const allDiplomaItems = [...winnerItems, ...participantItems];
  const vkBase = ['https://vk.com', 'id'].join('/');

  return (
    <section className="card animate-fade-up border-amber-400/50 bg-gradient-to-b from-amber-50/90 to-white p-5 shadow-[0_14px_34px_-10px_rgba(245,158,11,0.28),inset_0_1px_1px_rgba(255,255,255,0.8)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-ui flex items-center gap-2 text-lg font-bold text-amber-900">
          <Trophy className="h-5 w-5 text-amber-500 drop-shadow-xs" />
          <span>Победители</span>
        </h2>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="font-ui inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-[0_6px_18px_-3px_rgba(245,158,11,0.5),inset_0_1px_1px_rgba(255,255,255,0.75)] transition hover:-translate-y-0.5"
        >
          <Award className="h-4 w-4 text-slate-900" />
          <span>Дипломы и клип выпуска</span>
        </button>
      </div>

      <div className="space-y-3">
        {winners.map((w) => {
          const style = PLACE_STYLES.at(w.place - 1) || PLACE_STYLES.at(0)!;
          return (
            <div key={w.place} className={`rounded-2xl p-3.5 ring-1 ${style.bg} ${style.ring}`}>
              <p className={`font-ui mb-2 text-sm font-bold ${style.text}`}>
                {style.label}
                {w.poems.length > 1 && ' (место делят несколько участников)'} · {w.likes} {pluralLikes(w.likes)}
              </p>
              <div className="space-y-2">
                {w.poems.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => jumpToPoem(p.id)}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/80 bg-white/85 px-3 py-2 shadow-xs transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md"
                  >
                    <div className="min-w-0">
                      <p className="font-ui truncate text-sm font-semibold text-stone-900">
                        №{p.number} · {p.title}
                      </p>
                      {p.author && (
                        <a
                          href={`${vkBase}${p.author.vk_id}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => {
                            if (onOpenAuthor) {
                              e.preventDefault();
                              e.stopPropagation();
                              onOpenAuthor(p.author!);
                            }
                          }}
                          className="font-ui text-xs font-medium text-emerald-800 underline-offset-2 hover:underline"
                        >
                          {[p.author.first_name, p.author.last_name].filter(Boolean).join(' ')}
                        </a>
                      )}
                    </div>
                    {p.author?.photo_url && (
                      <img src={p.author.photo_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover shadow-xs" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <DiplomasModal
          items={allDiplomaItems}
          game={game}
          groupId={game && 'vk_group_id' in game ? game.vk_group_id : undefined}
          groupTitle={groupTitle}
          organizerName={organizerName}
          isKids={isKids}
          isFestivalPlan={effectivePlan === 'premium' || isSuperAdmin === true}
          onClose={() => setModalOpen(false)}
          onNotify={onNotify}
        />
      )}
    </section>
  );
}
