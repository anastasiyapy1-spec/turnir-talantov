import { Flame, RefreshCw, Sparkles, Swords, ThumbsUp, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { parseGameTheme } from '@/lib/themeImage';
import type { Poem } from '@/lib/types';

interface Props {
  poems: Poem[];
  currentUserId: string;
  canVote: boolean;
  onToggleLike: (poemId: string) => Promise<void> | void;
}

function pickRandomPair(pool: Poem[], excludeIds: string[] = []): [Poem, Poem] | null {
  if (pool.length < 2) return null;
  const fresh = pool.filter((p) => !excludeIds.includes(p.id));
  const source = fresh.length >= 2 ? fresh : pool;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  return [shuffled[0], shuffled[1]];
}

export function DuelArena({ poems, currentUserId, canVote, onToggleLike }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [pair, setPair] = useState<[Poem, Poem] | null>(null);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [duelsCount, setDuelsCount] = useState(0);

  const eligible = poems.filter((p) => p.author?.vk_id !== currentUserId);

  const nextPair = useCallback(
    (prevIds: string[] = []) => {
      setPair(pickRandomPair(eligible.length >= 2 ? eligible : poems, prevIds));
    },
    [eligible, poems]
  );

  useEffect(() => {
    if (expanded && !pair) {
      nextPair();
    }
  }, [expanded, pair, nextPair]);

  if (!canVote || poems.length < 2) return null;

  const handleChoose = async (chosen: Poem) => {
    if (votingId || !pair) return;
    setVotingId(chosen.id);
    try {
      if (!chosen.liked_by_me) {
        await onToggleLike(chosen.id);
      }
      setDuelsCount((c) => c + 1);
      window.setTimeout(() => {
        nextPair([pair[0].id, pair[1].id]);
        setVotingId(null);
      }, 380);
    } catch {
      setVotingId(null);
    }
  };

  return (
    <section className="card overflow-hidden border border-purple-400/40 bg-gradient-to-br from-slate-950 via-indigo-950/95 to-slate-900 p-4 text-white shadow-[0_18px_44px_-12px_rgba(124,58,237,0.5),inset_0_1px_1px_rgba(255,255,255,0.22)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-fuchsia-400 via-purple-500 to-indigo-700 text-white shadow-[0_8px_20px_-4px_rgba(168,85,247,0.65),inset_0_1px_2px_rgba(255,255,255,0.65)]">
            <Swords className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-ui text-sm font-bold tracking-wide text-white">
                3D-Арена Дуэлей · Баттл 1 на 1
              </h3>
              {duelsCount > 0 && (
                <span className="rounded-full bg-amber-400/20 px-2 py-0.5 font-ui text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/40">
                  Пройдено: {duelsCount}
                </span>
              )}
            </div>
            <p className="font-ui text-xs text-slate-300">
              Сравнивайте две случайные работы лицом к лицу и выбирайте фаворита
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!expanded) nextPair();
            setExpanded((v) => !v);
          }}
          className="font-ui inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-[0_6px_18px_-3px_rgba(245,158,11,0.55),inset_0_1px_1px_rgba(255,255,255,0.75)] transition hover:-translate-y-0.5"
        >
          <Flame className="h-3.5 w-3.5" />
          <span>{expanded ? 'Свернуть арену' : 'Начать дуэль'}</span>
        </button>
      </div>

      {expanded && pair && (
        <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
          <div className="relative grid grid-cols-1 gap-3 sm:grid-cols-2">
            {pair.map((work, index) => {
              const parsed = parseGameTheme(work.body);
              const isChosen = votingId === work.id;
              const authorLabel = work.author
                ? [work.author.first_name, work.author.last_name].filter(Boolean).join(' ')
                : `Участник №${work.number}`;

              return (
                <div
                  key={work.id}
                  className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-all duration-300 ${
                    isChosen
                      ? 'scale-[1.02] border-amber-400 bg-gradient-to-b from-amber-500/25 to-purple-900/60 shadow-[0_0_30px_rgba(251,191,36,0.45)]'
                      : 'border-white/15 bg-white/5 shadow-[0_12px_28px_-8px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.14)] hover:border-purple-400/50'
                  }`}
                >
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-white/10 px-2 py-0.5 font-ui text-[10px] font-bold text-purple-200">
                        {index === 0 ? 'Претендент А' : 'Претендент Б'} · №{work.number}
                      </span>
                      <span className="font-ui text-xs font-bold text-amber-300">❤️ {work.likes_count}</span>
                    </div>

                    {parsed.imageUrl && (
                      <div className="mb-2.5 overflow-hidden rounded-xl border border-white/10 bg-slate-900/80">
                        <img
                          src={parsed.imageUrl}
                          alt={work.title || `Работа №${work.number}`}
                          className="h-44 w-full object-cover"
                        />
                      </div>
                    )}

                    <h4 className="font-ui line-clamp-1 text-sm font-bold text-white">
                      {work.title || `Работа №${work.number}`}
                    </h4>
                    <p className="font-ui mt-0.5 text-[11px] text-emerald-300">{authorLabel}</p>

                    {parsed.title && (
                      <p className="mt-2 line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                        {parsed.title}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={votingId !== null}
                    onClick={() => void handleChoose(work)}
                    className={`font-ui mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                      work.liked_by_me
                        ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/50'
                        : 'bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 shadow-[0_6px_18px_-3px_rgba(16,185,129,0.5),inset_0_1px_1px_rgba(255,255,255,0.65)] hover:-translate-y-0.5'
                    }`}
                  >
                    {work.liked_by_me ? (
                      <>
                        <Trophy className="h-3.5 w-3.5" />
                        <span>Голос отдан · Следующая пара →</span>
                      </>
                    ) : (
                      <>
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span>Выбираю эту работу!</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}

            <div className="pointer-events-none hidden sm:flex sm:items-center sm:justify-center sm:absolute sm:inset-0">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-b from-rose-500 to-purple-800 font-ui text-xs font-black text-white shadow-[0_0_24px_rgba(244,63,94,0.85)]">
                VS
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="font-ui inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Sparkles className="h-3 w-3 text-amber-400" />
              Выбор в дуэли сразу засчитывает ваш голос за работу
            </span>
            <button
              type="button"
              onClick={() => nextPair([pair[0].id, pair[1].id])}
              className="font-ui inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/20"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Пропустить пару</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
