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
        return `
          <div class="diploma-page">
            <div class="outer-frame" style="border-color: ${st.borderHex}">
              <div class="inner-frame" style="border-color: ${st.borderHex}">
                <div class="header-org">${escapeHtml(communityName)}</div>
                <div class="platform-sub">Платформа творческих конкурсов «Турнир талантов»</div>
                
                <div class="title">ДИПЛОМ</div>
                <div class="subtitle">ЛАУРЕАТА КОНКУРСА</div>
                
                <div class="place-badge" style="background: ${st.accentHex}; color: ${st.borderHex}; border-color: ${st.borderHex}">
                  ${st.roman}
                </div>

                <div class="awarded-label">Награждается</div>
                <div class="author-name">${escapeHtml(item.authorName)}</div>

                <div class="work-desc">
                  за работу ${workTitle}<br/>
                  в рамках конкурса <strong>${escapeHtml(gameNum)}</strong> ${gameTheme ? `на тему ${escapeHtml(gameTheme)}` : ''}
                </div>

                <div class="footer">
                  <div class="footer-col">
                    <div class="line"></div>
                    <span>Организатор конкурса</span>
                  </div>
                  <div class="seal" style="border-color: ${st.borderHex}; color: ${st.borderHex}">
                    ТУРНИР<br/>ТАЛАНТОВ<br/>★
                  </div>
                  <div class="footer-col">
                    <div class="date-val">${escapeHtml(dateStr)}</div>
                    <div class="line"></div>
                    <span>Дата подведения итогов</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="ru">
      <head>
        <meta charset="UTF-8" />
        <title>Дипломы победителей — ${escapeHtml(communityName)}</title>
        <style>
          @page { size: A4 portrait; margin: 0; }
          * { box-sizing: border-box; }
          body { margin: 0; padding: 0; font-family: 'Georgia', 'Times New Roman', serif; background: #fff; color: #1c1917; }
          .diploma-page {
            width: 210mm;
            height: 297mm;
            padding: 14mm;
            page-break-after: always;
            display: flex;
            align-items: stretch;
            justify-content: center;
          }
          .diploma-page:last-child { page-break-after: auto; }
          .outer-frame {
            width: 100%;
            border: 4px double #b45309;
            padding: 6mm;
            display: flex;
            background: #fffdf9;
          }
          .inner-frame {
            width: 100%;
            border: 1.5px solid #b45309;
            padding: 16mm 14mm;
            display: flex;
            flex-direction: column;
            align-items: center;
            text-align: center;
            justify-content: space-between;
          }
          .header-org { font-size: 15pt; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: #292524; }
          .platform-sub { font-family: sans-serif; font-size: 9pt; color: #78716c; margin-top: 4px; }
          .title { font-size: 42pt; font-weight: bold; letter-spacing: 6px; margin-top: 18mm; color: #1c1917; }
          .subtitle { font-family: sans-serif; font-size: 12pt; letter-spacing: 3px; color: #57534e; margin-top: 4px; }
          .place-badge {
            margin-top: 12mm;
            padding: 8px 28px;
            border: 2px solid #b45309;
            border-radius: 30px;
            font-family: sans-serif;
            font-size: 15pt;
            font-weight: bold;
            letter-spacing: 2px;
          }
          .awarded-label { font-style: italic; font-size: 13pt; color: #57534e; margin-top: 14mm; }
          .author-name {
            font-size: 26pt;
            font-weight: bold;
            color: #064e3b;
            margin-top: 6mm;
            border-bottom: 1px solid #d6d3d1;
            padding-bottom: 6px;
            min-width: 70%;
          }
          .work-desc { font-size: 13pt; line-height: 1.6; color: #44403c; margin-top: 10mm; max-width: 85%; }
          .footer {
            width: 100%;
            display: flex;
            align-items: flex-end;
            justify-content: space-between;
            margin-top: auto;
            padding-top: 15mm;
            font-family: sans-serif;
            font-size: 9pt;
            color: #78716c;
          }
          .footer-col { width: 32%; text-align: center; }
          .line { border-top: 1px solid #a8a29e; margin-bottom: 5px; }
          .date-val { font-family: Georgia, serif; font-size: 11pt; color: #1c1917; margin-bottom: 4px; }
          .seal {
            width: 24mm;
            height: 24mm;
            border: 2px dashed #b45309;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 7pt;
            font-weight: bold;
            line-height: 1.2;
            transform: rotate(-12deg);
          }
        </style>
      </head>
      <body>${pagesHtml}</body>
      </html>
    `);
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
