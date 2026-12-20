import { Award, CheckCircle2, Crown, Download, Trophy, X } from 'lucide-react';
import { useState } from 'react';
import { computeWinners, formatMsk } from '@/lib/phase';
import type { Game, PersonInfo, Poem, SubscriptionPlan } from '@/lib/types';

interface Props {
  poems: Poem[];
  game?: Game | null;
  groupTitle?: string;
  effectivePlan?: SubscriptionPlan;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  onOpenAuthor?: (author: PersonInfo) => void;
  onUpgradePlan?: () => void;
  onNotify?: (message: string) => void;
}

function jumpToPoem(poemId: string) {
  const el = document.getElementById(`poem-card-${poemId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('winner-flash');
  void el.offsetWidth;
  el.classList.add('winner-flash');
  window.setTimeout(() => el.classList.remove('winner-flash'), 1600);
}

const PLACE_STYLES = [
  { bg: 'bg-amber-100', text: 'text-amber-900', ring: 'ring-amber-300', label: '1 место', roman: 'I МЕСТО', borderHex: '#b45309', accentHex: '#fef3c7' },
  { bg: 'bg-stone-200', text: 'text-stone-800', ring: 'ring-stone-300', label: '2 место', roman: 'II МЕСТО', borderHex: '#57534e', accentHex: '#f5f5f4' },
  { bg: 'bg-orange-50', text: 'text-orange-900', ring: 'ring-orange-200', label: '3 место', roman: 'III МЕСТО', borderHex: '#c2410c', accentHex: '#ffedd5' },
];

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number): number {
  const words = text.split(' ');
  let line = '';
  let currY = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, currY);
      line = words[n] + ' ';
      currY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, currY);
  return currY + lineHeight;
}

function renderDiplomaDataUrl(params: {
  communityName: string;
  romanPlace: string;
  borderHex: string;
  accentHex: string;
  authorName: string;
  workTitle: string;
  gameNum: string;
  gameTheme: string;
  dateStr: string;
}): string {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = params.borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(60, 60, W - 120, H - 120);

  ctx.lineWidth = 3;
  ctx.strokeRect(82, 82, W - 164, H - 164);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#292524';
  ctx.font = 'bold 34px Georgia, serif';
  let nextY = wrapCanvasText(ctx, params.communityName.toUpperCase(), W / 2, 185, W - 260, 44);

  ctx.fillStyle = '#78716c';
  ctx.font = '22px sans-serif';
  ctx.fillText('Платформа творческих конкурсов «Турнир талантов»', W / 2, nextY + 12);

  ctx.fillStyle = '#1c1917';
  ctx.font = 'bold 96px Georgia, serif';
  ctx.fillText('ДИПЛОМ', W / 2, 460);

  ctx.fillStyle = '#57534e';
  ctx.font = '600 28px sans-serif';
  ctx.fillText('ЛАУРЕАТА КОНКУРСА', W / 2, 515);

  const badgeW = 360;
  const badgeH = 74;
  const badgeX = (W - badgeW) / 2;
  const badgeY = 585;
  ctx.fillStyle = params.accentHex;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 37);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = params.borderHex;
  ctx.stroke();

  ctx.fillStyle = params.borderHex;
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(params.romanPlace, W / 2, badgeY + 49);

  ctx.fillStyle = '#57534e';
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillText('Награждается', W / 2, 770);

  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 58px Georgia, serif';
  const afterAuthorY = wrapCanvasText(ctx, params.authorName, W / 2, 855, W - 240, 68);

  ctx.strokeStyle = '#d6d3d1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, afterAuthorY - 42);
  ctx.lineTo(W - 220, afterAuthorY - 42);
  ctx.stroke();

  ctx.fillStyle = '#44403c';
  ctx.font = '32px Georgia, serif';
  const descText = `за работу ${params.workTitle} в рамках конкурса ${params.gameNum}${params.gameTheme ? ` на тему ${params.gameTheme}` : ''}`;
  wrapCanvasText(ctx, descText, W / 2, afterAuthorY + 45, W - 260, 48);

  const footerY = H - 220;
  ctx.strokeStyle = '#a8a29e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, footerY);
  ctx.lineTo(450, footerY);
  ctx.moveTo(W - 450, footerY);
  ctx.lineTo(W - 150, footerY);
  ctx.stroke();

  ctx.fillStyle = '#1c1917';
  ctx.font = '26px Georgia, serif';
  ctx.fillText(params.dateStr, W - 300, footerY - 16);

  ctx.fillStyle = '#78716c';
  ctx.font = '21px sans-serif';
  ctx.fillText('Организатор конкурса', 300, footerY + 34);
  ctx.fillText('Дата подведения итогов', W - 300, footerY + 34);

  ctx.save();
  ctx.translate(W / 2, footerY - 15);
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.strokeStyle = params.borderHex;
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = params.borderHex;
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('ТУРНИР', 0, -14);
  ctx.fillText('ТАЛАНТОВ', 0, 10);
  ctx.fillText('★', 0, 34);
  ctx.restore();

  return canvas.toDataURL('image/png');
}
export function WinnersBlock({
  poems,
  game,
  groupTitle,
  effectivePlan = 'free_trial',
  isAdmin = false,
  isSuperAdmin = false,
  onOpenAuthor,
  onUpgradePlan,
  onNotify,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [generatedList, setGeneratedList] = useState<Array<{ id: string; place: number; authorName: string; dataUrl: string }>>([]);

  const winners = computeWinners(poems);
  if (winners.length === 0) return null;

  const isUnlocked = (effectivePlan as string) === 'festival' || effectivePlan === 'premium' || isSuperAdmin;
  const allDiplomaItems = winners.flatMap((w) =>
    w.poems.map((p) => ({
      place: w.place,
      likes: w.likes,
      poem: p,
      authorName: p.author
        ? [p.author.first_name, p.author.last_name].filter(Boolean).join(' ') || `Участник id${p.author.vk_id}`
        : `Автор работы №${p.number}`,
    }))
  );

  const handleGenerateDiplomas = () => {
    if (!isUnlocked) return;
    const dateStr = game?.voting_deadline
      ? formatMsk(game.voting_deadline).split(',')[0]
      : new Date().toLocaleDateString('ru-RU');
    const communityName = groupTitle || 'Творческое сообщество ВКонтакте';
    const gameTheme = game?.theme ? `«${game.theme}»` : '';
    const gameNum = game?.number ? `Выпуск №${game.number}` : 'Творческий конкурс';

    const list = allDiplomaItems.map((item) => {
      const st = PLACE_STYLES[item.place - 1] || PLACE_STYLES[0];
      const workTitle = item.poem.title ? `«${item.poem.title}»` : `Произведение №${item.poem.number}`;
      const dataUrl = renderDiplomaDataUrl({
        communityName,
        romanPlace: st.roman,
        borderHex: st.borderHex,
        accentHex: st.accentHex,
        authorName: item.authorName,
        workTitle,
        gameNum,
        gameTheme,
        dateStr,
      });
      return { id: item.poem.id, place: item.place, authorName: item.authorName, dataUrl };
    });

    setGeneratedList(list);

    list.forEach((d, idx) => {
      window.setTimeout(() => {
        const a = document.createElement('a');
        a.href = d.dataUrl;
        a.download = `Диплом_${d.place}_место_${d.authorName.replace(/\s+/g, '_')}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }, idx * 250);
    });

    onNotify?.('Дипломы сформированы! Нажмите «Скачать» или зажмите картинку, чтобы сохранить.');
  };

  const previewItem = allDiplomaItems[0];

  return (
    <>
      <section className="card animate-fade-up border-amber-300 bg-gradient-to-b from-amber-50 to-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-ui flex items-center gap-2 text-lg font-semibold text-amber-900">
            <Trophy className="h-5 w-5 text-amber-600" />
            Победители
          </h2>

          <button
            type="button"
            onClick={() => {
              setGeneratedList([]);
              setModalOpen(true);
            }}
            className="font-ui inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-sm transition hover:bg-amber-100"
          >
            <Award className="h-4 w-4 text-amber-600" />
            Дипломы выпуска
            {!isUnlocked && (
              <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">99 ₽</span>
            )}
          </button>
        </div>

        <div className="space-y-3">
          {winners.map((w) => {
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
                            href={`https://vk.com{p.author.vk_id}`}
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
          <div className="card max-h-[90vh] w-full max-w-md overflow-y-auto p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-stone-900">Именные дипломы выпуска</h3>
                <p className="font-ui mt-0.5 text-xs text-stone-500">
                  Готовый комплект А4 (высокое качество для печати и соцсетей) — {allDiplomaItems.length}{' '}
                  {pluralDiplomas(allDiplomaItems.length)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {generatedList.length > 0 ? (
              <div className="mt-4 space-y-4">
                <p className="font-ui rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
                  Дипломы готовы! Нажмите кнопку <strong>«Скачать»</strong> под нужным дипломом (или зажмите картинку пальцем на телефоне → <em>«Сохранить изображение»</em>).
                </p>
                {generatedList.map((d) => (
                  <div key={`${d.place}-${d.id}`} className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-ui font-semibold text-stone-800">
                        {d.place} место — {d.authorName}
                      </span>
                      <a
                        href={d.dataUrl}
                        download={`Диплом_${d.place}_место_${d.authorName.replace(/\s+/g, '_')}.png`}
                        className="font-ui inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-900"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Скачать
                      </a>
                    </div>
                    <img src={d.dataUrl} alt={`Диплом ${d.authorName}`} className="w-full rounded-lg border border-stone-200 shadow-xs" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="relative mt-4 overflow-hidden rounded-xl border-2 border-double border-amber-600 bg-amber-50/40 p-5 text-center">
                  {!isUnlocked && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="-rotate-12 rounded-lg border-2 border-amber-700/30 bg-white/80 px-3 py-1 font-ui text-sm font-bold tracking-widest text-amber-900/40">
                        ОБРАЗЕЦ ПРЕВЬЮ
                      </span>
                    </div>
                  )}
                  <p className="font-ui text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    {groupTitle || 'Ваше сообщество ВКонтакте'}
                  </p>
                  <p className="mt-2 font-serif text-2xl font-bold tracking-widest text-stone-900">ДИПЛОМ</p>
                  <span className="mt-2 inline-block rounded-full border border-amber-600 bg-amber-100 px-3 py-0.5 font-ui text-[11px] font-bold text-amber-900">
                    I МЕСТО
                  </span>
                  {previewItem && (
                    <>
                      <p className="mt-3 font-serif text-base font-bold text-emerald-950">{previewItem.authorName}</p>
                      <p className="font-ui mt-1 text-xs text-stone-600">
                        {previewItem.poem.title
                          ? `За произведение «${previewItem.poem.title}»`
                          : `За работу №${previewItem.poem.number}`}
                      </p>
                    </>
                  )}
                </div>

                <div className="mt-4 space-y-1.5">
                  <p className="font-ui text-xs font-medium text-stone-700">В комплект войдут дипломы:</p>
                  <ul className="max-h-32 space-y-1 overflow-y-auto rounded-xl bg-stone-50 p-2.5 text-xs text-stone-600">
                    {allDiplomaItems.map((item) => (
                      <li key={`${item.place}-${item.poem.id}`} className="font-ui flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-stone-800">{item.authorName}</span>
                        <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          {item.place} место
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 space-y-2.5">
                  {isUnlocked ? (
                    <>
                      <p className="font-ui flex items-center justify-center gap-1.5 text-xs text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Доступно без ограничений на тарифе «Фестиваль»
                      </p>
                      <button
                        type="button"
                        onClick={handleGenerateDiplomas}
                        className="btn-primary w-full justify-center py-2.5 text-xs"
                      >
                        <Download className="h-4 w-4" />
                        Сформировать дипломы
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between rounded-xl bg-amber-50 px-3.5 py-2.5">
                        <span className="font-ui text-xs text-amber-950">Разовый пакет на весь выпуск:</span>
                        <span className="font-ui text-base font-bold text-amber-900">99 ₽</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onNotify?.(
                            'Онлайн-оплата через ЮKassa проходит проверку и подключится в ближайшие дни. На тарифе «Фестиваль» дипломы уже доступны бесплатно!'
                          );
                        }}
                        className="btn-primary w-full justify-center py-2.5 text-xs"
                      >
                        Купить пакет дипломов за 99 ₽
                      </button>
                      {isAdmin && onUpgradePlan && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalOpen(false);
                            onUpgradePlan();
                          }}
                          className="btn-secondary w-full justify-center py-2 text-xs"
                        >
                          <Crown className="h-3.5 w-3.5 text-amber-600" />
                          Или перейти на тариф «Фестиваль» (всё включено)
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function pluralLikes(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'лайк';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'лайка';
  return 'лайков';
}

function pluralDiplomas(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'диплом';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'диплома';
  return 'дипломов';
}
