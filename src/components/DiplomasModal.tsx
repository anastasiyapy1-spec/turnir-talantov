import { ArrowLeft, CheckCircle2, Download, FileText, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { buildDiplomasPdfBlob, renderDiplomaDataUrl } from '@/lib/diplomaCanvas';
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
            <h3 className="text-lg font-semibold text-stone-900">Именные дипломы выпуска</h3>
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
                Название сообщества / детского сада (запоминается):
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Например: Группа «Котята» д/с «Наш малыш»"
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
