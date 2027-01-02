import { ArrowLeft, CheckCircle2, Download, FileText, Film, ImagePlus, Pencil, Sparkles, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { buildDiplomasPdfBlob, renderDiplomaDataUrl } from '@/lib/diplomaCanvas';
import { generateContestTrailerVideo } from '@/lib/trailerCanvas';
import { createYookassaPayment } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { compressImageFile, parseGameTheme } from '@/lib/themeImage';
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
  groupId?: number;
  groupTitle?: string;
  organizerName?: string;
  isKids: boolean;
  isFestivalPlan?: boolean;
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

function getInitialStorage(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function getInitialCommunityTitle(groupTitle?: string): string {
  const raw = (groupTitle || '').trim();
  if (raw && !/^клуб\s*\/\s*группа\s*№/i.test(raw)) return raw;
  const saved = getInitialStorage(STORAGE_KEY_TITLE).trim();
  return saved || '';
}

export function DiplomasModal({
  items,
  game,
  groupId,
  groupTitle,
  organizerName,
  isKids,
  isFestivalPlan,
  onClose,
  onNotify,
}: Props) {
  const scopeKey = groupId || (game && 'vk_group_id' in game ? game.vk_group_id : undefined) || 'default';
  const STORAGE_KEY_LOGO = `tt_diploma_logo_${scopeKey}`;
  const STORAGE_KEY_TEMPLATE = `tt_diploma_template_${scopeKey}`;

  try {
    localStorage.removeItem('tt_diploma_logo_data');
    localStorage.removeItem('tt_diploma_template_data');
  } catch {}

  const [customTitle, setCustomTitle] = useState(() => getInitialCommunityTitle(groupTitle));
  const [customHeading, setCustomHeading] = useState<string>('ДИПЛОМ');
  const [logoDataUrl, setLogoDataUrl] = useState<string>(() => getInitialStorage(STORAGE_KEY_LOGO));
  const [templateDataUrl, setTemplateDataUrl] = useState<string>(() => getInitialStorage(STORAGE_KEY_TEMPLATE));
  const [useArenaStamp, setUseArenaStamp] = useState<boolean>(true);
  const [includeWorkMedia, setIncludeWorkMedia] = useState<boolean>(true);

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

  const prizeWinners = items.filter((it) => it.place >= 1 && it.place <= 3);
  const [selectedWinnerId, setSelectedWinnerId] = useState<string>(
    () => prizeWinners.at(0)?.poem.id || items.at(0)?.poem.id || ''
  );

  const handleUploadBrandImage = async (file: File | undefined, kind: 'logo' | 'template') => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      if (kind === 'logo') {
        setLogoDataUrl(compressed);
        try {
          localStorage.setItem(STORAGE_KEY_LOGO, compressed);
        } catch {}
        onNotify?.('Фирменный логотип площадки загружен и сохранён!');
      } else {
        setTemplateDataUrl(compressed);
        try {
          localStorage.setItem(STORAGE_KEY_TEMPLATE, compressed);
        } catch {}
        onNotify?.('Свой фирменный бланк диплома загружен!');
      }
    } catch {
      onNotify?.('Не удалось обработать изображение');
    }
  };

  const handleGenerateTrailer = async (options?: { isVip?: boolean; singleWinnerItem?: DiplomaItemInput }) => {
    if (videoBusy || items.length === 0) return;
    setVideoBusy(true);
    setVideoProgress(0);
    try {
      const targetItems = options?.singleWinnerItem ? [options.singleWinnerItem] : items;
      const blob = await generateContestTrailerVideo({
        gameTheme: game?.theme || customTitle || 'Творческий турнир',
        gameNumber: game?.number || 1,
        communityTitle: customTitle.trim(),
        isKids,
        isVip: options?.isVip === true,
        singleWinner: Boolean(options?.singleWinnerItem),
        items: targetItems.map((it) => ({
          place: it.place,
          likes: it.likes,
          poem: it.poem,
          authorName: (editedNames[it.poem.id] ?? it.authorName).trim() || it.authorName,
        })),
        onProgress: (p) => setVideoProgress(p),
      });
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      onNotify?.(
        options?.isVip
          ? 'VIP-видеоклип с музыкой и золотыми искрами готов!'
          : 'Видеоклип готов! Смотрите ниже или сохраните себе.'
      );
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

      const dObj = game?.voting_deadline ? new Date(game.voting_deadline) : new Date();
      const dateStr = `${String(dObj.getDate()).padStart(2, '0')}.${String(dObj.getMonth() + 1).padStart(2, '0')}.${dObj.getFullYear()}`;
      const gameTheme = game?.theme ? `«${game.theme}»` : '';
      const gameNum = game?.number ? `Выпуск №${game.number}` : 'Творческий конкурс';

      const list: GeneratedDiploma[] = [];
      for (const item of activeItems) {
        const st = PLACE_STYLES[item.place] || PARTICIPANT_STYLE;
        const workTitle = item.poem.title ? `«${item.poem.title}»` : `Произведение №${item.poem.number}`;
        const finalAuthor = (editedNames[item.poem.id] ?? item.authorName).trim() || item.authorName;

        const parsedWork = parseGameTheme(item.poem.body);
        const isVideoOrAudio =
          item.poem.media_type === 'video' ||
          item.poem.media_type === 'audio' ||
          /\.(mp4|webm|mov|mp3|wav|ogg)(\?|$)/i.test(parsedWork.imageUrl || '');
        const workImageUrl = includeWorkMedia && !isVideoOrAudio ? parsedWork.imageUrl || null : null;
        const workExcerpt = includeWorkMedia && !isVideoOrAudio && !workImageUrl ? parsedWork.title || '' : '';

        const dataUrl = await renderDiplomaDataUrl({
          communityName: trimmedTitle,
          organizerName: organizerName || '',
          logoDataUrl: logoDataUrl || null,
          customTemplateUrl: templateDataUrl || null,
          customHeading,
          useArenaStampAndDate: useArenaStamp,
          workImageUrl,
          workExcerpt,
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
  const previewItem = items.find((it) => selectedIds[it.poem.id] !== false) || items.at(0);
  const previewAuthorName = previewItem
    ? (editedNames[previewItem.poem.id] ?? previewItem.authorName).trim() || previewItem.authorName
    : '';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
      <div className="card max-h-[90vh] w-full max-w-md overflow-y-auto border border-emerald-400/30 p-5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.18)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-stone-900">Именные дипломы и клип выпуска</h3>
            <p className="font-ui mt-0.5 text-xs text-stone-500">
              Комплект А4 для печати — {selectedCount} из {items.length} шт.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-stone-200/70 bg-stone-100/70 p-1.5 text-stone-500 shadow-xs transition hover:scale-105 hover:text-stone-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {generatedList.length > 0 ? (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setGeneratedList([])}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Изменить данные
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadAllPdf()}
                disabled={pdfBusy}
                className="font-ui inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-[0_6px_18px_-3px_rgba(245,158,11,0.55),inset_0_1px_1px_rgba(255,255,255,0.6)] transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                <FileText className="h-3.5 w-3.5" />
                {pdfBusy ? 'Собираем PDF…' : `Скачать все одним PDF (${generatedList.length})`}
              </button>
            </div>

            {generatedList.map((d) => (
              <div
                key={`${d.place}-${d.id}`}
                className="space-y-2 rounded-2xl border border-stone-200/80 bg-stone-50/80 p-3 shadow-md"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-ui font-semibold text-stone-800">
                    {d.place > 0 && d.place <= 3 ? `${d.place} место` : 'Участник'} — {d.authorName}
                  </span>
                  <a
                    href={d.dataUrl}
                    download={`Диплом_${d.place > 0 && d.place <= 3 ? `${d.place}_место` : 'Участник'}_${d.authorName.replace(/\s+/g, '_')}.png`}
                    className="btn-primary px-2.5 py-1 text-[11px]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PNG
                  </a>
                </div>
                <img
                  src={d.dataUrl}
                  alt={`Диплом ${d.authorName}`}
                  className="w-full rounded-xl border border-stone-200 shadow-lg"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="space-y-2.5 rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3.5 shadow-inner">
              <div>
                <label className="font-ui flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                  <Pencil className="h-3.5 w-3.5 text-emerald-500" />
                  Наименование площадки (ставится по умолчанию):
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Например: Клуб «Золотые руки» или Группа «Котята»"
                  maxLength={140}
                  className="input mt-1 text-xs"
                />
              </div>

              <div>
                <label className="font-ui mb-1 block text-xs font-semibold text-stone-700">
                  Тип наградного документа:
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {['ДИПЛОМ', 'ГРАМОТА', 'БЛАГОДАРНОСТЬ'].map((docType) => (
                    <button
                      key={docType}
                      type="button"
                      onClick={() => setCustomHeading(docType)}
                      className={`font-ui rounded-xl py-1.5 text-[11px] font-bold transition ${
                        customHeading === docType
                          ? 'bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 shadow-xs'
                          : 'border border-stone-200 bg-white text-stone-700 hover:border-emerald-400'
                      }`}
                    >
                      {docType}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="space-y-1">
                  <label className="font-ui flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-400/60 bg-white/90 px-2.5 py-2 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50">
                    <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{logoDataUrl ? 'Заменить логотип' : 'Свой логотип'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadBrandImage(e.target.files?.item(0) || undefined, 'logo');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoDataUrl('');
                        try {
                          localStorage.removeItem(STORAGE_KEY_LOGO);
                        } catch {}
                      }}
                      className="font-ui flex w-full items-center justify-center gap-1 text-[10px] text-rose-500 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Убрать логотип</span>
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="font-ui flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-amber-400/70 bg-white/90 px-2.5 py-2 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-50">
                    <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{templateDataUrl ? 'Заменить бланк' : 'Свой бланк А4'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadBrandImage(e.target.files?.item(0) || undefined, 'template');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {templateDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setTemplateDataUrl('');
                        try {
                          localStorage.removeItem(STORAGE_KEY_TEMPLATE);
                        } catch {}
                      }}
                      className="font-ui flex w-full items-center justify-center gap-1 text-[10px] text-rose-500 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Убрать бланк</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="font-ui flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700">
                  <input
                    type="checkbox"
                    checked={useArenaStamp}
                    onChange={(e) => setUseArenaStamp(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>Официальная печать, подпись Арены и автодата итогов</span>
                </label>

                <label className="font-ui flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700">
                  <input
                    type="checkbox"
                    checked={includeWorkMedia}
                    onChange={(e) => setIncludeWorkMedia(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>Разместить фото или полный текст стиха на дипломе</span>
                </label>
              </div>
            </div>
            <div className="space-y-2 rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3.5 shadow-inner">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="font-ui text-xs font-semibold text-stone-700">Кому печатать (имена можно править):</p>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(Object.fromEntries(items.map((it) => [it.poem.id, true])))}
                    className="font-ui rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25"
                  >
                    Все ({items.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(Object.fromEntries(items.map((it) => [it.poem.id, it.place >= 1 && it.place <= 3])))
                    }
                    className="font-ui rounded-lg bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 ring-1 ring-amber-500/30 hover:bg-amber-500/25"
                  >
                    1–3 места
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(Object.fromEntries(items.map((it) => [it.poem.id, false])))}
                    className="font-ui rounded-lg bg-stone-200/60 px-2 py-0.5 text-[10px] font-medium text-stone-600 hover:bg-stone-300/60"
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
                        className="h-4 w-4 shrink-0 accent-emerald-600"
                      />
                      <span
                        className={`font-ui w-16 shrink-0 rounded-lg px-1.5 py-1 text-center text-[10px] font-bold shadow-xs ${
                          isPrize
                            ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950'
                            : 'bg-emerald-500/20 text-emerald-700'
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
                        className="input py-1 text-xs disabled:opacity-50"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-amber-400/70 bg-gradient-to-br from-amber-50 via-white to-amber-100/70 p-5 text-center shadow-[0_14px_30px_-8px_rgba(217,119,6,0.3),inset_0_2px_4px_rgba(255,255,255,0.9)]">
              {logoDataUrl && (
                <img src={logoDataUrl} alt="" className="mx-auto mb-2 h-10 w-10 rounded-xl object-contain" />
              )}
              {customTitle.trim() && (
                <p className="font-ui text-[10px] font-bold uppercase tracking-wider text-stone-600">
                  {customTitle.trim()}
                </p>
              )}
              <p className="mt-1 font-serif text-xl font-bold tracking-widest text-stone-900">{customHeading}</p>
              <span className="mt-2 inline-block rounded-full bg-gradient-to-b from-amber-300 to-amber-500 px-3.5 py-0.5 font-ui text-[11px] font-bold text-slate-950 shadow-sm">
                {previewItem && previewItem.place >= 1 && previewItem.place <= 3
                  ? `${previewItem.place} МЕСТО`
                  : 'УЧАСТНИК'}
              </span>
              {previewItem && (
                <div className="mt-3">
                  <p className="font-serif text-base font-bold text-emerald-950">{previewAuthorName}</p>
                  <p className="font-ui mt-1 text-xs text-stone-600">
                    {game?.theme ? `В конкурсе «${game.theme}»` : 'За победу в творческом конкурсе'}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <p className="font-ui flex items-center justify-center gap-1.5 text-xs font-medium text-emerald-500">
                <CheckCircle2 className="h-4 w-4" />
                <span>Открыто бесплатно для всех участников и организаторов</span>
              </p>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={busy || selectedCount === 0}
                className="btn-primary w-full justify-center py-3 text-xs shadow-[0_8px_24px_-4px_rgba(16,185,129,0.55),inset_0_1px_1px_rgba(255,255,255,0.5)]"
              >
                <Download className="h-4 w-4" />
                <span>{busy ? 'Рисуем дипломы…' : `Сформировать документы (${selectedCount})`}</span>
              </button>

              <div className="mt-3 space-y-2.5 border-t border-stone-200/70 pt-3.5">
                <button
                  type="button"
                  onClick={() => void handleGenerateTrailer({ isVip: false })}
                  disabled={videoBusy || items.length === 0}
                  className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-gradient-to-b from-emerald-500/20 to-teal-600/25 px-3 py-2.5 text-xs font-bold text-emerald-400 shadow-[0_6px_18px_-4px_rgba(16,185,129,0.35),inset_0_1px_1px_rgba(255,255,255,0.2)] transition hover:-translate-y-0.5"
                >
                  <Film className="h-4 w-4 text-emerald-400" />
                  <span>
                    {videoBusy
                      ? `Монтируем клип… ${videoProgress}%`
                      : 'Видеоклип турнира 9:16 (бесплатно, без звука)'}
                  </span>
                </button>

                {videoUrl && (
                  <div className="space-y-2 rounded-2xl border border-emerald-400/40 bg-slate-950 p-3 text-center shadow-lg">
                    <video src={videoUrl} controls playsInline className="mx-auto max-h-72 rounded-xl" />
                    <a
                      href={videoUrl}
                      download={`Клип_Турнир_Талантов_выпуск_${game?.number || 1}.webm`}
                      className="btn-primary w-full py-2 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Сохранить видеофайл на устройство
                    </a>
                  </div>
                )}

                {isFestivalPlan ? (
                  <div className="space-y-2 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 shadow-inner">
                    <p className="font-ui text-center text-[11px] font-bold text-amber-400">
                      👑 VIP-студия клипов с живой музыкой и золотыми искрами (тариф «Фестиваль»)
                    </p>
                    <label className="font-ui flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-amber-400/50 bg-slate-900/50 px-3 py-1.5 text-[11px] font-medium text-amber-300 transition hover:bg-slate-900/80">
                      <span>🎵 Загрузить треки в базу (drive.mp3, triumph.mp3, kids.mp3)</span>
                      <input
                        type="file"
                        accept=".mp3,audio/*"
                        multiple
                        className="hidden"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length === 0) return;
                          onNotify?.(`Загружаем треков: ${files.length} шт…`);
                          let okCount = 0;
                          let lastErr = '';
                          for (const f of files) {
                            const { error } = await supabase.storage
                              .from('vip-music')
                              .upload(f.name, f, { contentType: 'audio/mpeg', upsert: true });
                            if (!error) okCount++;
                            else lastErr = error.message;
                          }
                          e.target.value = '';
                          if (okCount > 0) {
                            onNotify?.(`Успешно загружено треков: ${okCount}! Теперь клипы будут с живой музыкой.`);
                          } else {
                            onNotify?.(`Ошибка загрузки: ${lastErr || 'проверьте размер файла (до 1 МБ)'}`);
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleGenerateTrailer({ isVip: true })}
                      disabled={videoBusy || items.length === 0}
                      className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-3 py-2.5 text-xs font-bold text-slate-950 shadow-[0_8px_24px_-4px_rgba(245,158,11,0.6),inset_0_1px_2px_rgba(255,255,255,0.75)] transition hover:-translate-y-0.5"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>Общий VIP-клип выпуска с музыкой (бесплатно)</span>
                    </button>

                    {(prizeWinners.length > 0 ? prizeWinners : items).length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <select
                          value={selectedWinnerId}
                          onChange={(e) => setSelectedWinnerId(e.target.value)}
                          className="input py-1.5 text-xs"
                        >
                          {(prizeWinners.length > 0 ? prizeWinners : items).map((w) => {
                            const name = (editedNames[w.poem.id] ?? w.authorName).trim() || w.authorName;
                            return (
                              <option key={w.poem.id} value={w.poem.id}>
                                {w.place > 0 ? `${w.place} место — ` : ''}
                                {name} (№{w.poem.number})
                              </option>
                            );
                          })}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const target = items.find((it) => it.poem.id === selectedWinnerId) || items.at(0);
                            if (target) void handleGenerateTrailer({ isVip: true, singleWinnerItem: target });
                          }}
                          disabled={videoBusy}
                          className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/70 bg-gradient-to-b from-purple-600 to-indigo-700 px-3 py-2.5 text-xs font-bold text-white shadow-[0_6px_18px_-3px_rgba(139,92,246,0.5),inset_0_1px_1px_rgba(255,255,255,0.4)] transition hover:-translate-y-0.5"
                        >
                          <Sparkles className="h-4 w-4 text-amber-300" />
                          <span>Персональный VIP-клип победителя (бесплатно)</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 shadow-inner">
                    <p className="font-ui text-center text-[11px] font-bold text-amber-400">
                      👑 VIP-студия клипов с живой музыкой и золотыми искрами
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const firstWork = items.at(0);
                          const payUrl = await createYookassaPayment({
                            userVkId: firstWork?.poem.author?.vk_id || 'guest',
                            itemType: 'vip_clip',
                            amount: 99,
                            description: `Общий VIP-клип выпуска №${game?.number || 1}`,
                          });
                          window.open(payUrl, '_blank', 'noopener,noreferrer');
                        } catch {
                          onNotify?.('Не удалось открыть оплату. Попробуйте чуть позже.');
                        }
                      }}
                      className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-3 py-2.5 text-xs font-bold text-slate-950 shadow-[0_8px_24px_-4px_rgba(245,158,11,0.6),inset_0_1px_2px_rgba(255,255,255,0.75)] transition hover:-translate-y-0.5"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>Общий VIP-клип выпуска (99 ₽)</span>
                    </button>

                    {(prizeWinners.length > 0 ? prizeWinners : items).length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <select
                          value={selectedWinnerId}
                          onChange={(e) => setSelectedWinnerId(e.target.value)}
                          className="input py-1.5 text-xs"
                        >
                          {(prizeWinners.length > 0 ? prizeWinners : items).map((w) => {
                            const name = (editedNames[w.poem.id] ?? w.authorName).trim() || w.authorName;
                            return (
                              <option key={w.poem.id} value={w.poem.id}>
                                {w.place > 0 ? `${w.place} место — ` : ''}
                                {name} (№{w.poem.number})
                              </option>
                            );
                          })}
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            const target = items.find((it) => it.poem.id === selectedWinnerId) || items.at(0);
                            const targetName = target
                              ? (editedNames[target.poem.id] ?? target.authorName).trim() || target.authorName
                              : 'победителя';
                            try {
                              const payUrl = await createYookassaPayment({
                                userVkId: target?.poem.author?.vk_id || 'guest',
                                workId: target?.poem.id,
                                itemType: 'vip_clip',
                                amount: 49,
                                description: `Персональный VIP-клип: ${targetName} (Выпуск №${game?.number || 1})`,
                              });
                              window.open(payUrl, '_blank', 'noopener,noreferrer');
                            } catch {
                              onNotify?.('Не удалось открыть оплату. Попробуйте чуть позже.');
                            }
                          }}
                          className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/70 bg-gradient-to-b from-purple-600 to-indigo-700 px-3 py-2.5 text-xs font-bold text-white shadow-[0_6px_18px_-3px_rgba(139,92,246,0.5),inset_0_1px_1px_rgba(255,255,255,0.4)] transition hover:-translate-y-0.5"
                        >
                          <Sparkles className="h-4 w-4 text-amber-300" />
                          <span>Персональный VIP-клип победителя (49 ₽)</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default DiplomasModal;
