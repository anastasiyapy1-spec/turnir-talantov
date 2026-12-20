import { CheckCircle2, Download, ImagePlus, X } from 'lucide-react';
import { useState } from 'react';
import { renderDiplomaDataUrl } from '@/lib/diplomaCanvas';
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

type GeneratedDiploma = {
  id: string;
  place: number;
  authorName: string;
  dataUrl: string;
};

const PLACE_HEX = [
  { roman: 'I МЕСТО', borderHex: '#b45309', accentHex: '#fef3c7' },
  { roman: 'II МЕСТО', borderHex: '#57534e', accentHex: '#f5f5f4' },
  { roman: 'III МЕСТО', borderHex: '#c2410c', accentHex: '#ffedd5' },
];

export function DiplomasModal({
  items,
  game,
  groupTitle,
  organizerName,
  isKids,
  onClose,
  onNotify,
}: Props) {
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [generatedList, setGeneratedList] = useState<GeneratedDiploma[]>([]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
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
      for (const item of items) {
        const st = PLACE_HEX.at(item.place - 1) || PLACE_HEX.at(0)!;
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

  const previewItem = items.at(0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
      <div className="card max-h-[90vh] w-full max-w-md overflow-y-auto p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-stone-900">Именные дипломы выпуска</h3>
            <p className="font-ui mt-0.5 text-xs text-stone-500">
              Готовый комплект А4 (для печати и соцсетей) — {items.length} шт.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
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
                <img
                  src={d.dataUrl}
                  alt={`Диплом ${d.authorName}`}
                  className="w-full rounded-lg border border-stone-200 shadow-xs"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 p-3">
              <label className="font-ui inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100">
                <ImagePlus className="h-3.5 w-3.5 text-emerald-700" />
                <span>{logoDataUrl ? 'Логотип загружен ✓' : 'Добавить логотип / эмблему'}</span>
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

            <div className="rounded-xl border-2 border-double border-amber-600 bg-amber-50/40 p-5 text-center">
              <p className="font-ui text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                {groupTitle || 'Творческое сообщество ВКонтакте'}
              </p>
              <p className="mt-2 font-serif text-2xl font-bold tracking-widest text-stone-900">ДИПЛОМ</p>
              <span className="mt-2 inline-block rounded-full border border-amber-600 bg-amber-100 px-3 py-0.5 font-ui text-[11px] font-bold text-amber-900">
                I МЕСТО
              </span>
              {previewItem && (
                <div className="mt-3">
                  <p className="font-serif text-base font-bold text-emerald-950">{previewItem.authorName}</p>
                  <p className="font-ui mt-1 text-xs text-stone-600">
                    {previewItem.poem.title
                      ? `За произведение «${previewItem.poem.title}»`
                      : `За работу №${previewItem.poem.number}`}
                  </p>
                </div>
              )}
              {organizerName && (
                <p className="font-ui mt-2 text-[11px] text-stone-500">Организатор: {organizerName}</p>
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
                disabled={busy}
                className="btn-primary w-full justify-center py-2.5 text-xs"
              >
                <Download className="h-4 w-4" />
                <span>{busy ? 'Рисуем дипломы…' : 'Сформировать дипломы'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
