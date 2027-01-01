import { CalendarPlus, ChevronDown, ChevronUp, Crown, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createGame } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { FORMAT_OPTIONS } from '@/lib/terms';
import { compressImageFile, encodeGameTheme } from '@/lib/themeImage';
import type { AccessMode, ContestFormat, CurrentUser, Game, HubCategory } from '@/lib/types';

interface Props {
  user: CurrentUser;
  groupId: number;
  currentGame: Game | null;
  isOpen: boolean;
  onToggle: () => void;
  subscriptionBadge: string | null;
  isFestival: boolean;
  defaultFormat: ContestFormat;
  defaultAccessMode: AccessMode;
  onCreated: (newFormat: ContestFormat, newAccessMode: AccessMode) => void;
  onPaywall: (message: string) => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

const MAX_POEMS_CHOICES =;

const HUB_CHOICES: Array<{ id: Exclude<HubCategory, 'all'>; icon: string; label: string }> = [
  { id: 'music', icon: '🎭', label: 'Творчество и музыка' },
  { id: 'pets', icon: '🐾', label: 'Битва хвостиков' },
  { id: 'craft', icon: '🧶', label: 'Рукоделие и уют' },
  { id: 'golden_hands', icon: '🌻', label: 'Золотые руки 50+' },
  { id: 'sport', icon: '💪', label: 'Спорт и ЗОЖ' },
  { id: 'ai_art', icon: '🤖', label: 'Нейро-арт и ИИ' },
  { id: 'business', icon: '💼', label: 'Бизнес и мастера' },
  { id: 'kids', icon: '🧸', label: 'Детские и семейные' },
];

export function AdminCreateGameSection({
  user,
  groupId,
  currentGame,
  isOpen,
  onToggle,
  subscriptionBadge,
  isFestival,
  defaultFormat,
  defaultAccessMode,
  onCreated,
  onPaywall,
  onError,
  onSuccess,
}: Props) {
  const [gameNumber, setGameNumber] = useState(() => (currentGame ? currentGame.number + 1 : 1));
  const [theme, setTheme] = useState('');
  const [themeImageData, setThemeImageData] = useState('');
  const [processingImg, setProcessingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [gameFormat, setGameFormat] = useState<ContestFormat>(defaultFormat);
  const [gameAccessMode, setGameAccessMode] = useState<AccessMode>(defaultAccessMode);
  const [hubCategory, setHubCategory] = useState<Exclude<HubCategory, 'all'>>('music');
  const [isKidsContest, setIsKidsContest] = useState(false);
  const [allowParentSubmissions, setAllowParentSubmissions] = useState(false);
  const [subscribersOnly, setSubscribersOnly] = useState(false);
  const [allowDisableReviews, setAllowDisableReviews] = useState(true);
  const [maxPoemsPerAuthor, setMaxPoemsPerAuthor] = useState<number>(3);
  const [submissionDeadline, setSubmissionDeadline] = useState('');
  const [votingDeadline, setVotingDeadline] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (currentGame) setGameNumber(currentGame.number + 1);
  }, [currentGame]);

  useEffect(() => {
    setGameFormat(defaultFormat);
    setGameAccessMode(defaultAccessMode);
  }, [defaultFormat, defaultAccessMode]);

  useEffect(() => {
    if (groupId <= 0) return;
    void supabase
      .from('communities')
      .select('hub_category')
      .eq('vk_group_id', groupId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.hub_category && data.hub_category !== 'all') {
          setHubCategory(data.hub_category as Exclude<HubCategory, 'all'>);
        }
      });
  }, [groupId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.item(0);
    if (!file) return;
    setProcessingImg(true);
    try {
      const compressed = await compressImageFile(file);
      setThemeImageData(compressed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось прикрепить картинку');
    } finally {
      setProcessingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCreateGame = async () => {
    if (!theme.trim() || creating || processingImg) return;
    setCreating(true);
    try {
      const subIso = submissionDeadline ? new Date(submissionDeadline).toISOString() : null;
      const voteIso = votingDeadline ? new Date(votingDeadline).toISOString() : null;
      const fullTheme = encodeGameTheme(theme, themeImageData);

      await createGame(
        user.vk_id,
        groupId,
        gameNumber,
        fullTheme,
        allowDisableReviews,
        gameFormat,
        gameAccessMode,
        isFestival ? maxPoemsPerAuthor : 3,
        subIso,
        voteIso,
        isKidsContest,
        subscribersOnly,
        isKidsContest && allowParentSubmissions
      );

      if (groupId > 0) {
        await supabase
          .from('communities')
          .update({ hub_category: isKidsContest ? 'kids' : hubCategory })
          .eq('vk_group_id', groupId);
      }

      setTheme('');
      setThemeImageData('');
      setSubmissionDeadline('');
      setVotingDeadline('');
      onSuccess(`Выпуск №${gameNumber} создан`);
      onCreated(gameFormat, gameAccessMode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка создания';
      if (msg.includes('SUBSCRIPTION_REQUIRED')) {
        onPaywall(msg.replace(/^.*?SUBSCRIPTION_REQUIRED:\s*/, ''));
      } else {
        onError(msg);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="card overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
      >
        <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
          <CalendarPlus className="h-4 w-4 text-emerald-700" />
          <span>Создать новый выпуск</span>
          {subscriptionBadge && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
              <Crown className="h-3 w-3" />
              <span>{subscriptionBadge}</span>
            </span>
          )}
        </span>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-stone-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-stone-400" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-3 border-t border-stone-100 p-5">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-ui mb-1 block text-xs text-stone-500">Номер</label>
              <input
                type="number"
                min={1}
                value={gameNumber}
                onChange={(e) => setGameNumber(Math.max(1, Number(e.target.value)))}
                className="input"
              />
            </div>
            <div className="col-span-2">
              <label className="font-ui mb-1 block text-xs text-stone-500">Тема конкурса</label>
              <input
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                placeholder="Например: Новогодняя сказка"
                maxLength={140}
                className="input"
              />
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <label className="font-ui flex cursor-pointer items-start gap-2.5 text-sm text-amber-950">
              <input
                type="checkbox"
                checked={isKidsContest}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsKidsContest(checked);
                  if (checked) {
                    setHubCategory('kids');
                    setGameFormat('creative');
                    setGameAccessMode('open');
                  }
                }}
                className="mt-0.5 h-4 w-4 accent-amber-600"
              />
              <span>
                <span className="font-semibold">Детский конкурс (по списку детей)</span>
                <span className="mt-0.5 block text-xs text-stone-600">
                  Праздничный дизайн дипломов, загрузка работ по списку детей и правило: от семьи голосуют не более 2 человек и не за своего ребёнка.
                </span>
              </span>
            </label>

            {isKidsContest && (
              <label className="font-ui mt-3 flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-amber-950">
                <input
                  type="checkbox"
                  checked={allowParentSubmissions}
                  onChange={(e) => setAllowParentSubmissions(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-amber-600"
                />
                <span>
                  <span className="font-semibold">Разрешить родителям самим загружать работы ребёнка</span>
                  <span className="mt-0.5 block text-[11px] text-stone-500">
                    Если выключено — фото загружает только организатор/педагог.
                  </span>
                </span>
              </label>
            )}
          </div>

          <label className="font-ui flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-800">
            <input
              type="checkbox"
              checked={subscribersOnly}
              onChange={(e) => setSubscribersOnly(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-emerald-800"
            />
            <span>
              <span className="font-semibold">Голосуют только подписчики сообщества</span>
              <span className="mt-0.5 block text-xs text-stone-500">
                Проголосовать смогут только подписчики вашей группы ВК.
              </span>
            </span>
          </label>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            {!themeImageData ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={processingImg}
                className="btn-secondary w-full justify-center text-xs"
              >
                {processingImg ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4 text-emerald-700" />}
                <span>{processingImg ? 'Обрабатываем картинку…' : 'Прикрепить картинку к теме (необязательно)'}</span>
              </button>
            ) : (
              <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                <img src={themeImageData} alt="Картинка к теме выпуска" className="mx-auto max-h-52 rounded-lg object-contain" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-secondary flex-1 py-1.5 text-xs">
                    Заменить картинку
                  </button>
                  <button type="button" onClick={() => setThemeImageData('')} className="btn-danger px-3 py-1.5 text-xs">
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Убрать</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-slate-900/5 via-emerald-500/5 to-teal-500/10 p-3.5 shadow-inner">
            <label className="font-ui mb-2 block text-xs font-bold text-stone-700">
              Раздел (хаб) на главной «Арене»
            </label>
            <div className="grid grid-cols-2 gap-2">
              {HUB_CHOICES.map((h) => {
                const active = (isKidsContest ? 'kids' : hubCategory) === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setHubCategory(h.id);
                      if (h.id === 'kids') {
                        setIsKidsContest(true);
                        setGameFormat('creative');
                        setGameAccessMode('open');
                      } else if (isKidsContest) {
                        setIsKidsContest(false);
                      }
                    }}
                    className={`font-ui flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? 'bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 shadow-[0_6px_16px_-3px_rgba(16,185,129,0.55),inset_0_1px_1px_rgba(255,255,255,0.7)]'
                        : 'border border-stone-200/80 bg-white/80 text-stone-700 shadow-2xs hover:-translate-y-0.5 hover:border-emerald-400'
                    }`}
                  >
                    <span className="text-base">{h.icon}</span>
                    <span className="truncate">{h.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="font-ui mb-1.5 block text-xs font-medium text-stone-600">Формат конкурса</label>
            <div className="grid grid-cols-2 gap-2">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setGameFormat(opt.value)}
                  className={`font-ui rounded-xl border p-2.5 text-left transition ${
                    gameFormat === opt.value
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.label}</p>
                  <p className="mt-0.5 text-[11px] text-stone-500">{opt.hint}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="font-ui mb-1.5 block text-xs font-medium text-stone-600">Режим участия</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGameAccessMode('open')}
                className={`font-ui rounded-xl border p-2.5 text-left transition ${
                  gameAccessMode === 'open'
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                }`}
              >
                <p className="text-xs font-semibold">Открытый конкурс</p>
                <p className="mt-0.5 text-[11px] text-stone-500">Вход сразу без одобрения</p>
              </button>
              <button
                type="button"
                onClick={() => setGameAccessMode('closed')}
                className={`font-ui rounded-xl border p-2.5 text-left transition ${
                  gameAccessMode === 'closed'
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                }`}
              >
                <p className="text-xs font-semibold">Закрытый клуб</p>
                <p className="mt-0.5 text-[11px] text-stone-500">Вход после одобрения админом</p>
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
            <p className="font-ui text-xs font-semibold text-stone-800">Сроки приёма и голосования</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="font-ui mb-1 block text-xs text-stone-600">Окончание приёма работ</label>
                <input
                  type="datetime-local"
                  value={submissionDeadline}
                  onChange={(e) => setSubmissionDeadline(e.target.value)}
                  className="input bg-white text-xs"
                />
              </div>
              <div>
                <label className="font-ui mb-1 block text-xs text-stone-600">Окончание голосования</label>
                <input
                  type="datetime-local"
                  value={votingDeadline}
                  onChange={(e) => setVotingDeadline(e.target.value)}
                  className="input bg-white text-xs"
                />
              </div>
            </div>
            <p className="font-ui text-[11px] text-stone-500">
              Если оставить даты пустыми: приём до пятницы 12:00 МСК, голосование до субботы 12:00 МСК.
            </p>
          </div>

          {isFestival && (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
              <p className="font-ui flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <Crown className="h-3.5 w-3.5 text-amber-600" />
                <span>Максимум работ от одного участника (тариф «Фестиваль»)</span>
              </p>
              <div className="grid grid-cols-4 gap-2">
                {MAX_POEMS_CHOICES.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setMaxPoemsPerAuthor(cnt)}
                    className={`font-ui rounded-xl border py-2 text-xs font-semibold transition ${
                      maxPoemsPerAuthor === cnt
                        ? 'border-emerald-700 bg-emerald-800 text-white'
                        : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="font-ui flex cursor-pointer items-center gap-2.5 rounded-xl bg-stone-50 px-3.5 py-2.5 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={allowDisableReviews}
              onChange={(e) => setAllowDisableReviews(e.target.checked)}
              className="h-4 w-4 accent-emerald-800"
            />
            <span>Разрешить авторам отключать рецензии на свои работы</span>
          </label>

          <button
            type="button"
            onClick={() => void handleCreateGame()}
            disabled={!theme.trim() || creating || processingImg}
            className="btn-primary w-full"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarPlus className="h-4 w-4" />}
            <span>Запустить выпуск №{gameNumber}</span>
          </button>
        </div>
      )}
    </div>
  );
}
