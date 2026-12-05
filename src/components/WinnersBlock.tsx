import { Trophy } from 'lucide-react';
import { computeWinners } from '@/lib/phase';
import type { PersonInfo, Poem } from '@/lib/types';

interface Props {
  poems: Poem[];
  onOpenAuthor?: (author: PersonInfo) => void;
}

function jumpToPoem(poemId: string) {
  const el = document.getElementById(`poem-card-${poemId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('winner-flash');
  // Restart the animation on repeated clicks.
  void el.offsetWidth;
  el.classList.add('winner-flash');
  window.setTimeout(() => el.classList.remove('winner-flash'), 1600);
}

const PLACE_STYLES = [
  { bg: 'bg-amber-100', text: 'text-amber-900', ring: 'ring-amber-300', label: '1 место' },
  { bg: 'bg-stone-200', text: 'text-stone-800', ring: 'ring-stone-300', label: '2 место' },
  { bg: 'bg-orange-50', text: 'text-orange-900', ring: 'ring-orange-200', label: '3 место' },
];

export function WinnersBlock({ poems, onOpenAuthor }: Props) {
  const winners = computeWinners(poems);
  if (winners.length === 0) return null;

  return (
    <section className="card animate-fade-up border-amber-300 bg-gradient-to-b from-amber-50 to-white p-5">
      <h2 className="font-ui mb-4 flex items-center gap-2 text-lg font-semibold text-amber-900">
        <Trophy className="h-5 w-5 text-amber-600" />
        Победители
      </h2>
      <div className="space-y-3">
        {winners.map((w, i) => {
          const style = PLACE_STYLES[w.place - 1];
          return (
            <div key={w.place} className={`rounded-xl p-3 ring-1 ${style.bg} ${style.ring}`}>
              <p className={`font-ui mb-2 text-sm font-semibold ${style.text}`}>
                {style.label}
                {w.poems.length > 1 && ' (место делят несколько участников)'} · {w.likes}{' '}
                {pluralLikes(w.likes)}
              </p>
              <div className="space-y-2">
                {w.poems.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => jumpToPoem(p.id)}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-white/80 px-3 py-2 transition hover:bg-white hover:shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-ui truncate text-sm font-medium text-stone-900">
                        №{p.number} · {p.title}
                      </p>
                      {p.author && (
                        <a
                          href={`https://vk.com/id${p.author.vk_id}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => {
                            if (onOpenAuthor) {
                              e.preventDefault();
                              e.stopPropagation();
                              onOpenAuthor(p.author!);
                            }
                          }}
                          className="font-ui text-xs text-emerald-900 underline-offset-2 hover:underline"
                        >
                          {[p.author.first_name, p.author.last_name].filter(Boolean).join(' ')}
                        </a>
                      )}
                    </div>
                    {p.author?.photo_url && (
                      <img src={p.author.photo_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function pluralLikes(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'лайк';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'лайка';
  return 'лайков';
}
