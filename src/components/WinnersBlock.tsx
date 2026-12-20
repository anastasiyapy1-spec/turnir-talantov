import { Award, CheckCircle2, Download, ImagePlus, Trophy, X } from 'lucide-react';
import { useState } from 'react';
import { renderDiplomaDataUrl } from '@/lib/diplomaCanvas';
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

type GeneratedDiploma = {
  id: string;
  place: number;
  authorName: string;
  dataUrl: string;
};

const PLACE_STYLES = [
  { bg: 'bg-amber-100', text: 'text-amber-900', ring: 'ring-amber-300', label: '1 место', roman: 'I МЕСТО', borderHex: '#b45309', accentHex: '#fef3c7' },
  { bg: 'bg-stone-200', text: 'text-stone-800', ring: 'ring-stone-300', label: '2 место', roman: 'II МЕСТО', borderHex: '#57534e', accentHex: '#f5f5f4' },
  { bg: 'bg-orange-50', text: 'text-orange-900', ring: 'ring-orange-200', label: '3 место', roman: 'III МЕСТО', borderHex: '#c2410c', accentHex: '#ffedd5' },
];

function jumpToPoem(poemId: string) {
  const el = document.getElementById(`poem-card-${poemId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('winner-flash');
  void el.offsetWidth;
  el.classList.add('winner-flash');
  window.setTimeout(() => el.classList.remove('winner-flash'), 1600);
}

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
