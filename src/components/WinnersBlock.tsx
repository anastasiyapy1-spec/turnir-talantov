import { Award, CheckCircle2, Crown, Printer, Trophy, X } from 'lucide-react';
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
  const winners = computeWinners(poems);
  if (winners.length === 0) return null;

  const isUnlocked = effectivePlan === 'premium' || isSuperAdmin;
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

  const handlePrintPdf = () => {
    if (!isUnlocked) return;
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      onNotify?.('Разрешите всплывающие окна в браузере, чтобы сохранить PDF-дипломы.');
      return;
    }

    const dateStr = game?.voting_deadline
      ? formatMsk(game.voting_deadline).split(',')[0]
      : new Date().toLocaleDateString('ru-RU');
    const communityName = groupTitle || 'Творческое сообщество ВКонтакте';
    const gameTheme = game?.theme ? `«${game.theme}»` : '';
    const gameNum = game?.number ? `Выпуск №${game.number}` : 'Творческий конкурс';

    const pagesHtml = allDiplomaItems
      .map((item) => {
        const st = PLACE_STYLES[item.place - 1] || PLACE_STYLES[0];
        const workTitle = item.poem.title ? `«${escapeHtml(item.poem.title)}»` : `Произведение №${item.poem.number}`;
        return [
          '<div class="diploma-page">',
          `<div class="outer-frame" style="border-color: ${st.borderHex}">`,
          `<div class="inner-frame" style="border-color: ${st.borderHex}">`,
          `<div class="header-org">${escapeHtml(communityName)}</div>`,
          '<div class="platform-sub">Платформа творческих конкурсов «Турнир талантов»</div>',
          '<div class="title">ДИПЛОМ</div>',
          '<div class="subtitle">ЛАУРЕАТА КОНКУРСА</div>',
          `<div class="place-badge" style="background: ${st.accentHex}; color: ${st.borderHex}; border-color: ${st.borderHex}">${st.roman}</div>`,
          '<div class="awarded-label">Награждается</div>',
          `<div class="author-name">${escapeHtml(item.authorName)}</div>`,
          `<div class="work-desc">за работу ${workTitle}<br/>в рамках конкурса <strong>${escapeHtml(gameNum)}</strong> ${gameTheme ? `на тему ${escapeHtml(gameTheme)}` : ''}</div>`,
          '<div class="footer">',
          '<div class="footer-col"><div class="line"></div><span>Организатор конкурса</span></div>',
          `<div class="seal" style="border-color: ${st.borderHex}; color: ${st.borderHex}">ТУРНИР<br/>ТАЛАНТОВ<br/>★</div>`,
          `<div class="footer-col"><div class="date-val">${escapeHtml(dateStr)}</div><div class="line"></div><span>Дата подведения итогов</span></div>`,
          '</div></div></div></div>',
        ].join('');
      })
      .join('');

    const htmlDoc = [
      '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8" />',
      `<title>Дипломы победителей — ${escapeHtml(communityName)}</title>`,
      '<style>',
      '@page { size: A4 portrait; margin: 0; }',
      '* { box-sizing: border-box; }',
      "body { margin: 0; padding: 0; font-family: 'Georgia', 'Times New Roman', serif; background: #fff; color: #1c1917; }",
      '.diploma-page { width: 210mm; height: 297mm; padding: 14mm; page-break-after: always; display: flex; align-items: stretch; justify-content: center; }',
      '.diploma-page:last-child { page-break-after: auto; }',
      '.outer-frame { width: 100%; border: 4px double #b45309; padding: 6mm; display: flex; background: #fffdf9; }',
      '.inner-frame { width: 100%; border: 1.5px solid #b45309; padding: 16mm 14mm; display: flex; flex-direction: column; align-items: center; text-align: center; justify-content: space-between; }',
      '.header-org { font-size: 15pt; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: #292524; }',
      '.platform-sub { font-family: sans-serif; font-size: 9pt; color: #78716c; margin-top: 4px; }',
      '.title { font-size: 42pt; font-weight: bold; letter-spacing: 6px; margin-top: 18mm; color: #1c1917; }',
      '.subtitle { font-family: sans-serif; font-size: 12pt; letter-spacing: 3px; color: #57534e; margin-top: 4px; }',
      '.place-badge { margin-top: 12mm; padding: 8px 28px; border: 2px solid #b45309; border-radius: 30px; font-family: sans-serif; font-size: 15pt; font-weight: bold; letter-spacing: 2px; }',
      '.awarded-label { font-style: italic; font-size: 13pt; color: #57534e; margin-top: 14mm; }',
      '.author-name { font-size: 26pt; font-weight: bold; color: #064e3b; margin-top: 6mm; border-bottom: 1px solid #d6d3d1; padding-bottom: 6px; min-width: 70%; }',
      '.work-desc { font-size: 13pt; line-height: 1.6; color: #44403c; margin-top: 10mm; max-width: 85%; }',
      '.footer { width: 100%; display: flex; align-items: flex-end; justify-content: space-between; margin-top: auto; padding-top: 15mm; font-family: sans-serif; font-size: 9pt; color: #78716c; }',
      '.footer-col { width: 32%; text-align: center; }',
      '.line { border-top: 1px solid #a8a29e; margin-bottom: 5px; }',
      '.date-val { font-family: Georgia, serif; font-size: 11pt; color: #1c1917; margin-bottom: 4px; }',
      '.seal { width: 24mm; height: 24mm; border: 2px dashed #b45309; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 7pt; font-weight: bold; line-height: 1.2; transform: rotate(-12deg); }',
      '</style></head>',
      `<body>${pagesHtml}</body></html>`,
    ].join('');

    printWindow.document.write(htmlDoc);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      printWindow.print();
    }, 300);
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
            onClick={() => setModalOpen(true)}
            className="font-ui inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-sm transition hover:bg-amber-100"
          >
            <Award className="h-4 w-4 text-amber-600" />
            Дипломы выпуска (PDF)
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
                  Готовый комплект А4 (PDF) для всех призёров ({allDiplomaItems.length}{' '}
                  {pluralDiplomas(allDiplomaItems.length)})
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
                    onClick={handlePrintPdf}
                    className="btn-primary w-full justify-center py-2.5 text-xs"
                  >
                    <Printer className="h-4 w-4" />
                    Сформировать и сохранить в PDF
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
          </div>
        </div>
      )}
    </>
  );
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
