import { Award, CheckCircle2, Download, ImagePlus, Trophy, X } from 'lucide-react';
import { useState } from 'react';
import { computeWinners, formatMsk } from '@/lib/phase';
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

function drawKidsDecorations(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const stars = [
    { x: 155, y: 165, r: 22, color: '#fbbf24' },
    { x: W - 155, y: 165, r: 22, color: '#34d399' },
    { x: 145, y: 690, r: 16, color: '#60a5fa' },
    { x: W - 145, y: 690, r: 16, color: '#f472b6' },
    { x: 165, y: 1220, r: 20, color: '#a78bfa' },
    { x: W - 165, y: 1220, r: 20, color: '#fb923c' },
  ];
  for (const s of stars) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = s.color;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      ctx.lineTo(Math.cos(((18 + i * 72) * Math.PI) / 180) * s.r, -Math.sin(((18 + i * 72) * Math.PI) / 180) * s.r);
      ctx.lineTo(Math.cos(((54 + i * 72) * Math.PI) / 180) * (s.r * 0.45), -Math.sin(((54 + i * 72) * Math.PI) / 180) * (s.r * 0.45));
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const clouds = [
    { x: 210, y: 260, scale: 0.9 },
    { x: W - 210, y: 260, scale: 0.9 },
  ];
  for (const c of clouds) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.scale, c.scale);
    ctx.fillStyle = '#bae6fd';
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(-25, 10, 22, 0, Math.PI * 2);
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.arc(28, 10, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(185, H - 360);
  ctx.rotate((-32 * Math.PI) / 180);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-10, -45, 20, 75);
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.moveTo(-10, -45);
  ctx.lineTo(0, -68);
  ctx.lineTo(10, -45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(-4, -59);
  ctx.lineTo(0, -68);
  ctx.lineTo(4, -59);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(-10, 30, 20, 12);
  ctx.restore();

  ctx.save();
  ctx.translate(W - 185, H - 360);
  ctx.rotate((32 * Math.PI) / 180);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(-6, -35, 12, 75);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-8, -48, 16, 13);
  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.moveTo(-8, -48);
  ctx.quadraticCurveTo(-12, -68, 0, -76);
  ctx.quadraticCurveTo(12, -68, 8, -48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(155, 960);
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 28, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const dots = [
    { dx: -16, dy: -8, c: '#ef4444' },
    { dx: 0, dy: -14, c: '#3b82f6' },
    { dx: 16, dy: -6, c: '#10b981' },
    { dx: 12, dy: 10, c: '#f59e0b' },
  ];
  for (const d of dots) {
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.dx, d.dy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOfficialSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-10 * Math.PI) / 180);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('ТУРНИР', 0, -10);
  ctx.fillText('ТАЛАНТОВ', 0, 10);
  ctx.font = '14px sans-serif';
  ctx.fillText('★ ★ ★', 0, 28);
  ctx.restore();
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function renderDiplomaDataUrl(params: {
  communityName: string;
  organizerName: string;
  logoDataUrl?: string | null;
  isKids: boolean;
  romanPlace: string;
  borderHex: string;
  accentHex: string;
  authorName: string;
  workTitle: string;
  gameNum: string;
  gameTheme: string;
  dateStr: string;
}): Promise<string> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = params.isKids ? '#fffbeb' : '#fffdf9';
  ctx.fillRect(0, 0, W, H);

  if (params.isKids) {
    drawKidsDecorations(ctx, W, H);
  }

  ctx.strokeStyle = params.borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(56, 56, W - 112, H - 112);

  ctx.lineWidth = 3;
  ctx.strokeRect(78, 78, W - 156, H - 156);

  let topY = 165;
  if (params.logoDataUrl) {
    const logoImg = await loadImageSafe(params.logoDataUrl);
    if (logoImg) {
      const maxLogo = 110;
      const scale = Math.min(maxLogo / logoImg.width, maxLogo / logoImg.height);
      const lw = logoImg.width * scale;
      const lh = logoImg.height * scale;
      ctx.drawImage(logoImg, (W - lw) / 2, 115, lw, lh);
      topY = 115 + lh + 48;
    }
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#292524';
  ctx.font = 'bold 34px Georgia, serif';
  const afterOrgY = wrapCanvasText(ctx, params.communityName.toUpperCase(), W / 2, topY, W - 260, 44);

  ctx.fillStyle = '#78716c';
  ctx.font = '21px sans-serif';
  ctx.fillText('Платформа творческих конкурсов «Турнир талантов»', W / 2, afterOrgY + 10);

  ctx.fillStyle = '#1c1917';
  ctx.font = 'bold 94px Georgia, serif';
  ctx.fillText('ДИПЛОМ', W / 2, 480);

  ctx.fillStyle = '#57534e';
  ctx.font = '600 27px sans-serif';
  ctx.fillText(params.isKids ? 'ПОБЕДИТЕЛЯ ТВОРЧЕСКОГО КОНКУРСА' : 'ЛАУРЕАТА КОНКУРСА', W / 2, 535);

  const badgeW = 360;
  const badgeH = 74;
  const badgeX = (W - badgeW) / 2;
  const badgeY = 600;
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
  ctx.fillText('Награждается', W / 2, 780);

  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 58px Georgia, serif';
  const afterAuthorY = wrapCanvasText(ctx, params.authorName, W / 2, 865, W - 240, 68);

  ctx.strokeStyle = '#d6d3d1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, afterAuthorY - 42);
  ctx.lineTo(W - 220, afterAuthorY - 42);
  ctx.stroke();

  ctx.fillStyle = '#44403c';
  ctx.font = '31px Georgia, serif';
  const descText = `за работу ${params.workTitle} в рамках конкурса ${params.gameNum}${params.gameTheme ? ` на тему ${params.gameTheme}` : ''}`;
  wrapCanvasText(ctx, descText, W / 2, afterAuthorY + 45, W - 260, 48);

  const footerY = H - 210;
  ctx.strokeStyle = '#a8a29e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, footerY);
  ctx.lineTo(470, footerY);
  ctx.moveTo(W - 470, footerY);
  ctx.lineTo(W - 140, footerY);
  ctx.stroke();

  if (params.organizerName) {
    ctx.fillStyle = '#1c1917';
    ctx.font = '24px Georgia, serif';
    ctx.fillText(params.organizerName, 305, footerY - 16);
  }

  ctx.fillStyle = '#1c1917';
  ctx.font = '25px Georgia, serif';
  ctx.fillText(params.dateStr, W - 305, footerY - 16);

  ctx.fillStyle = '#78716c';
  ctx.font = '20px sans-serif';
  ctx.fillText('Организатор конкурса', 305, footerY + 34);
  ctx.fillText('Дата подведения итогов', W - 305, footerY + 34);

  drawOfficialSeal(ctx, W / 2, footerY - 15, params.borderHex);

  return canvas.toDataURL('image/png');
}
type GeneratedDiploma = {
  id: string;
  place: number;
  authorName: string;
  dataUrl: string;
};

export function WinnersBlock({
  poems,
  game,
  groupTitle,
  organizerName,
  isKidsContest = false,
  onOpenAuthor,
  onNotify,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [generatedList, setGeneratedList] = useState<GeneratedDiploma[]>([]);

  const winners = computeWinners(poems);
  if (winners.length === 0) return null;

  const isKids = Boolean(isKidsContest || (game && 'is_kids_contest' in game && game.is_kids_contest));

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

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateDiplomas = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const dateStr = game?.voting_deadline
        ? formatMsk(game.voting_deadline).split(',').at(0) || new Date().toLocaleDateString('ru-RU')
        : new Date().toLocaleDateString('ru-RU');
      const communityName = groupTitle?.trim() || 'Творческое сообщество ВКонтакте';
      const gameTheme = game?.theme ? `«${game.theme}»` : '';
      const gameNum = game?.number ? `Выпуск №${game.number}` : 'Творческий конкурс';

      const list: GeneratedDiploma[] = [];
      for (const item of allDiplomaItems) {
        const st = PLACE_STYLES.at(item.place - 1) || PLACE_STYLES.at(0)!;
        const workTitle = item.poem.title ? `«${item.poem.title}»` : `Произведение №${item.poem.number}`;
        const dataUrl = await renderDiplomaDataUrl({
          communityName,
          organizerName: organizerName || '',
          logoDataUrl,
          isKids,
          romanPlace: st.roman,
          borderHex: st.borderHex,
          accentHex: st.accentHex,
          authorName: item.authorName,
          workTitle,
          gameNum,
          gameTheme,
          dateStr,
        });
        list.push({ id: item.poem.id, place: item.place, authorName: item.authorName, dataUrl });
      }

      setGeneratedList(list);
      onNotify?.('Дипломы сформированы! Нажмите «Скачать» под нужным дипломом.');
    } finally {
      setBusy(false);
    }
  };

  const previewItem = allDiplomaItems.at(0);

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
          </button>
        </div>

        <div className="space-y-3">
          {winners.map((w) => {
            const style = PLACE_STYLES.at(w.place - 1) || PLACE_STYLES.at(0)!;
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
                  Готовый комплект А4 (для печати и соцсетей) — {allDiplomaItems.length}{' '}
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
                <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-stone-50 p-3">
                  <label className="font-ui inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100">
                    <ImagePlus className="h-3.5 w-3.5 text-emerald-700" />
                    {logoDataUrl ? 'Логотип загружен ✓' : 'Добавить логотип / эмблему'}
                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  </label>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoDataUrl(null)}
                      className="font-ui text-xs text-red-600 hover:underline"
                    >
                      Убрать
                    </button>
                  )}
                </div>

                <div className="relative mt-4 overflow-hidden rounded-xl border-2 border-double border-amber-600 bg-amber-50/40 p-5 text-center">
                  <p className="font-ui text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    {groupTitle || 'Творческое сообщество ВКонтакте'}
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
                  {organizerName && (
                    <p className="font-ui mt-2 text-[11px] text-stone-500">Организатор: {organizerName}</p>
                  )}
                </div>

                <div className="mt-5 space-y-2.5">
                  <p className="font-ui flex items-center justify-center gap-1.5 text-xs text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Открыто бесплатно для всех участников и организаторов
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleGenerateDiplomas()}
                    disabled={busy}
                    className="btn-primary w-full justify-center py-2.5 text-xs"
                  >
                    <Download className="h-4 w-4" />
                    {busy ? 'Рисуем дипломы…' : 'Сформировать дипломы'}
                  </button>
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
                    {groupTitle || 'Творческое сообщество ВКонтакте'}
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
                  {organizerName && (
                    <p className="font-ui mt-2 text-[11px] text-stone-500">Организатор: {organizerName}</p>
                  )}
                </div>

                <div className="mt-5 space-y-2.5">
                  <p className="font-ui flex items-center justify-center gap-1.5 text-xs text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Открыто бесплатно для всех участников и организаторов
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleGenerateDiplomas()}
                    disabled={busy}
                    className="btn-primary w-full justify-center py-2.5 text-xs"
                  >
                    <Download className="h-4 w-4" />
                    {busy ? 'Рисуем дипломы…' : 'Сформировать дипломы'}
                  </button>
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
