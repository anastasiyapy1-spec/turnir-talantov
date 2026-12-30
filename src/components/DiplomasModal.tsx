import { ArrowLeft, CheckCircle2, Download, FileText, Film, Pencil, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { buildDiplomasPdfBlob, renderDiplomaDataUrl } from '@/lib/diplomaCanvas';
import { generateContestTrailerVideo } from '@/lib/trailerCanvas';
import { createYookassaPayment } from '@/lib/api';
import { formatMsk } from '@/lib/phase';
import type { ArchiveGame, Game, Poem } from '@/lib/types';

export interface DiplomaItemInput {
  place: number;
  likes: number;
  poem: Poem;
  authorName: string;
}

interface Props {
  items: DiplomaItemInput[];
  game?: Game | ArchiveGame | null;
  groupTitle?: string;
  organizerName?: string;
  isKids: boolean;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

type GeneratedDiploma = { id: string; place: number; authorName: string; dataUrl: string };

const PLACE_STYLES: Record<number, { roman: string; borderHex: string; accentHex: string }> = {
  1: { roman: 'I МЕСТО', borderHex: '#b45309', accentHex: '#fef3c7' },
  2: { roman: 'II МЕСТО', borderHex: '#57534e', accentHex: '#f5f5f4' },
  3: { roman: 'III МЕСТО', borderHex: '#c2410c', accentHex: '#ffedd5' },
};

const PARTICIPANT_STYLE = { roman: 'УЧАСТНИК', borderHex: '#047857', accentHex: '#d1fae5' };
const STORAGE_KEY_TITLE = 'tt_diploma_community_title';

function getInitialCommunityTitle(groupTitle?: string): string {
  const raw = (groupTitle || '').trim();
  if (raw && !/^клуб\s*\/\s*группа\s*№/i.test(raw)) return raw;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_TITLE);
    if (saved && saved.trim()) return saved.trim();
  } catch {}
  return '';
}

export function DiplomasModal({ items, game, groupTitle, organizerName, isKids, onClose, onNotify }: Props) {
  const [customTitle, setCustomTitle] = useState(() => getInitialCommunityTitle(groupTitle));
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(items.map((it) => [it.poem.id, true]))
  );
  const [editedNames, setEditedNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((it) => [it.poem.id, it.authorName]))
  );
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [generatedList, setGeneratedList] = useState<GeneratedDiploma[]>([]);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const handleGenerateTrailer = async () => {
    if (videoBusy || items.length === 0) return;
    setVideoBusy(true);
    setVideoProgress(0);
    try {
      const blob = await generateContestTrailerVideo({
        gameTheme: game?.theme || customTitle || 'Творческий турнир',
        gameNumber: game?.number || 1,
        isKids,
        poems: items.map((it) => it.poem),
        onProgress: (p) => setVideoProgress(p),
      });
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      onNotify?.('Видеоклип готов! Смотрите ниже или сохраните себе.');

    } catch {
      onNotify?.('Не удалось записать видео на этом устройстве. Попробуйте в браузере Chrome или Яндекс.');
    } finally {
      setVideoBusy(false);
    }
  };
  const handleTitleChange = (val: string) => {
    setCustomTitle(val);
    try {
      localStorage.setItem(STORAGE_KEY_TITLE, val);
    } catch {}
  };

  const handleGenerate = async () => {
    const activeItems = items.filter((it) => selectedIds[it.poem.id] !== false);
    if (busy || activeItems.length === 0) return;
    setBusy(true);
    try {
      const trimmedTitle = customTitle.trim();
      try {
        localStorage.setItem(STORAGE_KEY_TITLE, trimmedTitle);
      } catch {}

      const dateStr = game?.voting_deadline
        ? formatMsk(game.voting_deadline).split(',')[0] || new Date().toLocaleDateString('ru-RU')
        : new Date().toLocaleDateString('ru-RU');
      const gameTheme = game?.theme ? `«${game.theme}»` : '';
      const gameNum = game?.number ? `Выпуск №${game.number}` : 'Творческий конкурс';

      const list: GeneratedDiploma[] = [];
      for (const item of activeItems) {
        const st = PLACE_STYLES[item.place] || PARTICIPANT_STYLE;
        const workTitle = item.poem.title ? `«${item.poem.title}»` : `Произведение №${item.poem.number}`;
        const finalAuthor = (editedNames[item.poem.id] ?? item.authorName).trim() || item.authorName;

        const dataUrl = await renderDiplomaDataUrl({
          communityName: trimmedTitle,
          organizerName: organizerName || '',
          logoDataUrl: null,
          isKids,
          romanPlace: st.roman,
          borderHex: st.borderHex,
          accentHex: st.accentHex,
          authorName: finalAuthor,
          workTitle,
          gameNum,
          gameTheme,
          dateStr,
        });
        list.push({ id: item.poem.id, place: item.place, authorName: finalAuthor, dataUrl });
      }
      setGeneratedList(list);
      onNotify?.('Дипломы сформированы! Можно скачать все одним PDF или по отдельности.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadAllPdf = async () => {
    if (pdfBusy || generatedList.length === 0) return;
    setPdfBusy(true);
    try {
      const blob = await buildDiplomasPdfBlob(generatedList.map((d) => d.dataUrl));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Дипломы${game?.number ? `_выпуск_${game.number}` : ''}_${generatedList.length}_шт.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      onNotify?.('PDF-файл со всеми дипломами скачивается!');
    } finally {
      setPdfBusy(false);
    }
  };

  const selectedCount = items.filter((it) => selectedIds[it.poem.id] !== false).length;
  const previewItem = items.find((it) => selectedIds[it.poem.id] !== false) || items[0];
  const previewAuthorName = previewItem
    ? (editedNames[previewItem.poem.id] ?? previewItem.authorName).trim() || previewItem.authorName
    : '';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
      <div className="card max-h-[90vh] w-full max-w-md overflow-y-auto p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-stone-900">Именные дипломы и клип выпуска</h3>
            <p className="font-ui mt-0.5 text-xs text-stone-500">
              Комплект А4 для печати — {selectedCount} из {items.length} шт.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        {generatedList.length > 0 ? (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setGeneratedList([])}
                className="font-ui inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Изменить данные
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadAllPdf()}
                disabled={pdfBusy}
                className="font-ui inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 disabled:opacity-60"
              >
                <FileText className="h-3.5 w-3.5" />
                {pdfBusy ? 'Собираем PDF…' : `Скачать все одним PDF (${generatedList.length})`}
              </button>
            </div>

            {generatedList.map((d) => (
              <div key={`${d.place}-${d.id}`} className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-ui font-semibold text-stone-800">
                    {d.place > 0 && d.place <= 3 ? `${d.place} место` : 'Участник'} — {d.authorName}
                  </span>
                  <a
                    href={d.dataUrl}
                    download={`Диплом_${d.place > 0 && d.place <= 3 ? `${d.place}_место` : 'Участник'}_${d.authorName.replace(/\s+/g, '_')}.png`}
                    className="font-ui inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-900"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PNG
                  </a>
                </div>
                <img src={d.dataUrl} alt={`Диплом ${d.authorName}`} className="w-full rounded-lg border border-stone-200 shadow-xs" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-3">
              <label className="font-ui flex items-center gap-1 text-xs font-medium text-stone-700">
                <Pencil className="h-3 w-3 text-emerald-700" />
                Название сообщества / площадки (запоминается):
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Например: Клуб «Золотые руки» или Группа «Котята»"
                maxLength={140}
                className="input bg-white text-xs"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="font-ui text-xs font-medium text-stone-700">Кому печатать (имена можно править):</p>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(Object.fromEntries(items.map((it) => [it.poem.id, true])))}
                    className="font-ui rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 ring-1 ring-stone-200 hover:bg-emerald-50"
                  >
                    Все ({items.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(Object.fromEntries(items.map((it) => [it.poem.id, it.place >= 1 && it.place <= 3])))}
                    className="font-ui rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-stone-200 hover:bg-amber-50"
                  >
                    1–3 места
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(Object.fromEntries(items.map((it) => [it.poem.id, false])))}
                    className="font-ui rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-stone-500 ring-1 ring-stone-200 hover:bg-stone-100"
                  >
                    Снять
                  </button>
                </div>
              </div>

              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {items.map((item) => {
                  const checked = selectedIds[item.poem.id] !== false;
                  const isPrize = item.place >= 1 && item.place <= 3;
                  return (
                    <div key={item.poem.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setSelectedIds((p) => ({ ...p, [item.poem.id]: !checked }))}
                        className="h-4 w-4 shrink-0 accent-emerald-700"
                      />
                      <span
                        className={`font-ui w-16 shrink-0 rounded-md px-1.5 py-1 text-center text-[10px] font-bold ${
                          isPrize ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {isPrize ? `${item.place} место` : 'Участник'}
                      </span>
                      <input
                        type="text"
                        value={editedNames[item.poem.id] ?? item.authorName}
                        onChange={(e) => setEditedNames((p) => ({ ...p, [item.poem.id]: e.target.value }))}
                        disabled={!checked}
                        maxLength={100}
                        className="input bg-white py-1 text-xs disabled:opacity-50"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border-2 border-double border-amber-600 bg-amber-50/40 p-5 text-center">
              {customTitle.trim() && (
                <p className="font-ui text-[10px] font-semibold uppercase tracking-wider text-stone-600">
                  {customTitle.trim()}
                </p>
              )}
              <p className="mt-2 font-serif text-2xl font-bold tracking-widest text-stone-900">ДИПЛОМ</p>
              <span className="mt-2 inline-block rounded-full border border-amber-600 bg-amber-100 px-3 py-0.5 font-ui text-[11px] font-bold text-amber-900">
                {previewItem && previewItem.place >= 1 && previewItem.place <= 3
                  ? `${previewItem.place} МЕСТО`
                  : 'УЧАСТНИК'}
              </span>
              {previewItem && (
                <div className="mt-3">
                  <p className="font-serif text-base font-bold text-emerald-950">{previewAuthorName}</p>
                  <p className="font-ui mt-1 text-xs text-stone-600">
                    {game?.theme ? `За участие в конкурсе «${game.theme}»` : 'За победу в творческом конкурсе'}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <p className="font-ui flex items-center justify-center gap-1.5 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>Открыто бесплатно для всех участников и организаторов</span>
              </p>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={busy || selectedCount === 0}
                className="btn-primary w-full justify-center py-2.5 text-xs"
              >
                <Download className="h-4 w-4" />
                <span>{busy ? 'Рисуем дипломы…' : `Сформировать дипломы (${selectedCount})`}</span>
              </button>

              <div className="mt-3 grid grid-cols-1 gap-2 border-t border-stone-200 pt-3">
                <button
                  type="button"
                  onClick={() => void handleGenerateTrailer()}
                  disabled={videoBusy || items.length === 0}
                  className="btn-secondary w-full justify-center border-emerald-300 bg-emerald-50/70 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <Film className="h-4 w-4 text-emerald-700" />
                  <span>
                    {videoBusy
                      ? `Монтируем клип… ${videoProgress}%`
                      : 'Скачать видеоклип турнира 9:16 (бесплатно)'}
                                    {videoUrl && (
                  <div className="space-y-2 rounded-xl border border-emerald-200 bg-stone-900 p-2.5 text-center">
                    <video
                      src={videoUrl}
                      controls
                      playsInline
                      className="mx-auto max-h-72 rounded-lg"
                    />
                    <a
                      href={videoUrl}
                      download={`Клип_Турнир_Талантов_выпуск_${game?.number || 1}.webm`}
                      className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Сохранить видеофайл на устройство
                    </a>
                  </div>
                )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const payUrl = await createYookassaPayment({
                        userVkId: items[0]?.poem.author?.vk_id || 'guest',
                        itemType: 'vip_clip',
                        amount: 249,
                        description: `VIP-видеоклип с песней (Выпуск №${game?.number || 1})`,
                      });
                      window.location.href = payUrl;
                    } catch {
                      onNotify?.('Не удалось открыть оплату. Попробуйте чуть позже.');
                    }
                  }}

                  className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:from-amber-600 hover:to-orange-600"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Заказать VIP-клип с именной песней (249 ₽)</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default DiplomasModal;
