import {
  Baby,
  Ban,
  BookOpen,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Heart,
  ImagePlus,
  LifeBuoy,
  Loader2,
  MessageSquarePlus,
  Send,
  Settings,
  Share2,
  Shield,
  ShieldOff,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  adminAddChildrenBulk,
  adminAddPoem,
  adminAddReviewAs,
  adminDeleteChild,
  adminToggleLikeAs,
  adminUnlinkRepresentative,
  approveByVkId,
  approveUser,
  blockUser,
  createGame,
  getCommunitySettings,
  getSubscriptionState,
  listChildren,
  listMySupportTickets,
  listUsers,
  rejectUser,
  saveCommunitySettings,
  setRole,
  submitSupportTicket,
} from '@/lib/api';
import type { CommunityChild, SubscriptionState, SupportTicketRow } from '@/lib/api';
import { FORMAT_OPTIONS, termsFor } from '@/lib/terms';
import { buildAnthologyText, buildInvitationText, buildResultsListText, buildResultsText } from '@/lib/texts';
import { compressImageFile, encodeGameTheme, parseGameTheme } from '@/lib/themeImage';
import { displayName, roleLabel, statusLabel } from '@/lib/types';
import type { AccessMode, AdminUserRow, ContestFormat, CurrentUser, Game, Phase, Poem } from '@/lib/types';
import { copyTextSafe, fetchGroupsInfoByIds, sendText, shareResult, shareToChat } from '@/lib/vk';
import { SubscriptionBlock } from './SubscriptionBlock';

const APP_BASE_URL = ['https://vk.ru', 'app54945253'].join('/');
const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

interface Props {
  user: CurrentUser;
  groupId: number;
  currentGame: Game | null;
  phase: Phase;
  poems: Poem[];
  onRefresh: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

type AdminSection = 'settings' | 'tools' | 'create' | 'kids' | 'members' | 'support' | null;

function formatEndDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

export function AdminPanel({ user, groupId, currentGame, phase, poems, onRefresh, onError, onSuccess }: Props) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [subscription, setSubscription] = useState<SubscriptionState | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallMessage, setPaywallMessage] = useState('');

  const [format, setFormat] = useState<ContestFormat>('poetry');
  const [accessMode, setAccessMode] = useState<AccessMode>('closed');
  const [chatUrl, setChatUrl] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const [gameNumber, setGameNumber] = useState(() => (currentGame ? currentGame.number + 1 : 1));
  const [theme, setTheme] = useState('');
  const [themeImageData, setThemeImageData] = useState('');
  const [processingImg, setProcessingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [gameFormat, setGameFormat] = useState<ContestFormat>('poetry');
  const [gameAccessMode, setGameAccessMode] = useState<AccessMode>('closed');
  const [isKidsContest, setIsKidsContest] = useState(false);
  const [allowParentSubmissions, setAllowParentSubmissions] = useState(false);
  const [subscribersOnly, setSubscribersOnly] = useState(false);
  const [allowDisableReviews, setAllowDisableReviews] = useState(true);
  const [maxPoemsPerAuthor, setMaxPoemsPerAuthor] = useState<number>(3);
  const [submissionDeadline, setSubmissionDeadline] = useState('');
  const [votingDeadline, setVotingDeadline] = useState('');
  const [creating, setCreating] = useState(false);

  const [childrenList, setChildrenList] = useState<CommunityChild[]>([]);
  const [bulkChildrenText, setBulkChildrenText] = useState('');

  const [approveRef, setApproveRef] = useState('');
  const [addAuthorRef, setAddAuthorRef] = useState('');
  const [addTitle, setAddTitle] = useState('');
  const [addBody, setAddBody] = useState('');
  const [readerRef, setReaderRef] = useState('');
  const [readerPoemNumber, setReaderPoemNumber] = useState(1);
  const [readerReviewBody, setReaderReviewBody] = useState('');

  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportImage, setSupportImage] = useState('');
  const [myTickets, setMyTickets] = useState<SupportTicketRow[]>([]);
  const [sendingTicket, setSendingTicket] = useState(false);
  const supportFileRef = useRef<HTMLInputElement | null>(null);

  const [openSection, setOpenSection] = useState<AdminSection>('create');
  const toggleSection = (key: Exclude<AdminSection, null>) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };
  const cleanCurrentGame = currentGame
    ? { ...currentGame, theme: parseGameTheme(currentGame.theme).title }
    : null;

  useEffect(() => {
    if (currentGame) setGameNumber(currentGame.number + 1);
  }, [currentGame]);

  const loadSubscription = useCallback(async () => {
    try {
      const sub = await getSubscriptionState(user.vk_id, groupId);
      setSubscription(sub);
    } catch {
      /* ignore */
    }
  }, [user.vk_id, groupId]);

  const loadSettings = useCallback(async () => {
    try {
      const settings = await getCommunitySettings(user.vk_id, groupId);
      if (settings) {
        setFormat(settings.format);
        setGameFormat(settings.format);
        setAccessMode(settings.access_mode);
        setGameAccessMode(settings.access_mode);
        setChatUrl(settings.chat_url);
      }
    } catch {
      /* ignore */
    }
  }, [user.vk_id, groupId]);

  const loadChildrenList = useCallback(async () => {
    try {
      const list = await listChildren(user.vk_id, groupId);
      setChildrenList(list);
    } catch {
      /* ignore */
    }
  }, [user.vk_id, groupId]);

  const loadMyTickets = useCallback(async () => {
    try {
      const list = await listMySupportTickets(user.vk_id);
      setMyTickets(list);
    } catch {
      /* ignore */
    }
  }, [user.vk_id]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await listUsers(user.vk_id, groupId));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки списка');
    } finally {
      setLoading(false);
    }
  }, [user.vk_id, groupId, onError]);

  useEffect(() => {
    void loadUsers();
    void loadSettings();
    void loadSubscription();
    void loadChildrenList();
    void loadMyTickets();
  }, [loadUsers, loadSettings, loadSubscription, loadChildrenList, loadMyTickets]);

  const isFestival = subscription?.effective_plan === 'premium';

  const handleSaveSettings = async () => {
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      await saveCommunitySettings(user.vk_id, groupId, format, accessMode, chatUrl.trim());
      onSuccess('Ссылка сообщества сохранена');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
      setFormat(gameFormat);
      setAccessMode(gameAccessMode);
      setTheme('');
      setThemeImageData('');
      setSubmissionDeadline('');
      setVotingDeadline('');
      onSuccess(`Выпуск №${gameNumber} создан`);
      void loadSubscription();
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка создания';
      if (msg.includes('SUBSCRIPTION_REQUIRED')) {
        setPaywallMessage(msg.replace(/^.*?SUBSCRIPTION_REQUIRED:\s*/, ''));
        setPaywallOpen(true);
      } else {
        onError(msg);
      }
    } finally {
      setCreating(false);
    }
  };

  const runAction = async (fn: () => Promise<void>, successMessage?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      if (successMessage) onSuccess(successMessage);
      await loadUsers();
      await loadChildrenList();
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkAddChildren = async () => {
    if (!bulkChildrenText.trim()) return;
    await runAction(async () => {
      const added = await adminAddChildrenBulk(user.vk_id, groupId, bulkChildrenText);
      setBulkChildrenText('');
      onSuccess(`Добавлено воспитанников: ${added}`);
    });
  };
  const handleAdminAddPoem = async () => {
    if (!addAuthorRef.trim() || !addBody.trim()) return;
    await runAction(async () => {
      await adminAddPoem(user.vk_id, groupId, addAuthorRef.trim(), addTitle.trim(), addBody.trim());
      setAddAuthorRef('');
      setAddTitle('');
      setAddBody('');
    }, 'Работа добавлена от имени участника');
  };

  const handleReaderLike = async () => {
    if (!readerRef.trim()) return;
    await runAction(async () => {
      const res = await adminToggleLikeAs(user.vk_id, groupId, readerRef.trim(), readerPoemNumber);
      onSuccess(res.liked ? `Голос читателя для №${readerPoemNumber} учтён` : `Голос читателя с №${readerPoemNumber} снят`);
    });
  };

  const handleReaderReview = async () => {
    if (!readerReviewBody.trim()) return;
    await runAction(async () => {
      await adminAddReviewAs(user.vk_id, groupId, readerRef.trim(), readerPoemNumber, readerReviewBody.trim());
      setReaderReviewBody('');
    }, `Рецензия к №${readerPoemNumber} добавлена`);
  };

  const buildAnthology = () => {
    if (!cleanCurrentGame) return '';
    return buildAnthologyText(cleanCurrentGame, poems);
  };

  const handleCopyAnthology = async () => {
    const text = buildAnthology();
    if (!text) return;
    try {
      await copyTextSafe(text);
      onSuccess('Сборник скопирован');
    } catch {
      onError('Не удалось скопировать');
    }
  };

  const handleSendAnthology = async () => {
    const text = buildAnthology();
    if (!text) return;
    try {
      const result = await sendText(text);
      onSuccess(result === 'shared' ? 'Сборник отправлен' : 'Сборник скопирован в буфер — вставьте его в запись или сообщение');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось отправить');
    }
  };

  const handleDownloadAnthology = () => {
    const text = buildAnthology();
    if (!text || !cleanCurrentGame) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vypusk-${cleanCurrentGame.number}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePostResultsWall = async () => {
    if (!cleanCurrentGame) return;
    try {
      const result = await shareResult(buildResultsText(cleanCurrentGame, poems));
      if (result === 'copied') onSuccess('Текст итогов скопирован в буфер — вставьте его в новую запись на стене сообщества');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось подготовить итоги');
    }
  };

  const handleCopyResultsList = async () => {
    if (!cleanCurrentGame) return;
    try {
      await copyTextSafe(buildResultsListText(cleanCurrentGame, poems));
      onSuccess('Список итогов скопирован');
    } catch {
      onError('Не удалось скопировать');
    }
  };

  const appShareLink = groupId > 0 ? `${APP_BASE_URL}#group=${groupId}` : APP_BASE_URL;

  const buildFullInvite = async () => {
    if (!cleanCurrentGame) return '';
    let communityName: string | undefined;
    if (groupId > 0) {
      const info = await fetchGroupsInfoByIds([groupId]).catch(() => ({}));
      communityName = info[groupId]?.name;
    }
    return buildInvitationText(cleanCurrentGame, appShareLink, {
      communityName,
      organizerName: displayName(user),
    });
  };

  const handleSendInvite = async () => {
    const text = await buildFullInvite();
    if (!text) return;
    try {
      const result = await shareToChat(text, appShareLink);
      onSuccess(
        result === 'shared'
          ? 'Текст приглашения скопирован в буфер — вставьте его при отправке!'
          : 'Приглашение скопировано — отправьте в чат'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось отправить');
    }
  };

  const handleCopyInvite = async () => {
    const text = await buildFullInvite();
    if (!text) return;
    try {
      await copyTextSafe(text);
      onSuccess('Приглашение скопировано');
    } catch {
      onError('Не удалось скопировать');
    }
  };

  const pendingUsers = users.filter((u) => u.status === 'pending');
  const otherUsers = users.filter((u) => u.status !== 'pending');
  const isAdmin = true;
  const terms = termsFor(currentGame?.format ?? gameFormat);

  const subscriptionBadge = (() => {
    if (!subscription) return null;
    if (subscription.is_paid_active) {
      const name = subscription.plan === 'premium' ? 'Фестиваль' : 'Клубный';
      return `${name}${subscription.expires_at ? ` до ${formatEndDate(subscription.expires_at)}` : ''}`;
    }
    return subscription.can_create_game ? 'Пробный (1 выпуск)' : 'Пробный исчерпан';
  })();
  return (
    <div className="space-y-4">
      <SubscriptionBlock
        user={user}
        groupId={groupId}
        isTestGroup={groupId === 0}
        subscription={subscription}
        onRefresh={() => {
          void loadSubscription();
          onRefresh();
        }}
        onError={onError}
        onSuccess={onSuccess}
      />

      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('create')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <CalendarPlus className="h-4 w-4 text-emerald-700" />
            Создать новый выпуск
            {subscriptionBadge && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
                <Crown className="h-3 w-3" />
                {subscriptionBadge}
              </span>
            )}
          </span>
          {openSection === 'create' ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openSection === 'create' && (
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

            <label className="font-ui flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-sm text-amber-950">
              <input
                type="checkbox"
                checked={isKidsContest}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsKidsContest(checked);
                  if (checked) {
                    setGameFormat('creative');
                    setGameAccessMode('open');
                  }
                }}
                className="mt-0.5 h-4 w-4 accent-amber-600"
              />
              <span>
                <span className="font-semibold">Детский конкурс (по списку воспитанников)</span>
                <span className="mt-0.5 block text-xs text-stone-600">
                  Включает яркое солнечное оформление, загрузку работ по списку детей на главном экране и правило: от каждой семьи голосуют не более 2 человек и не за своего ребёнка.
                </span>
              </span>
            </label>

            {isKidsContest && (
              <label className="font-ui flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm text-amber-950">
                <input
                  type="checkbox"
                  checked={allowParentSubmissions}
                  onChange={(e) => setAllowParentSubmissions(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-amber-600"
                />
                <span>
                  <span className="font-semibold">Разрешить родителям самим загружать работы своего ребёнка</span>
                  <span className="mt-0.5 block text-xs text-stone-500">
                    Если галочка выключена — фото работ загружает только воспитатель. Если включена — родители также смогут загрузить работу своего ребёнка.
                  </span>
                </span>
              </label>
            )}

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
                  Участвовать может любой одобренный пользователь, но проголосовать за работы смогут только подписчики вашей группы ВК.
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
                  {processingImg ? 'Обрабатываем картинку…' : 'Прикрепить картинку к теме (необязательно)'}
                </button>
              ) : (
                <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <img
                    src={themeImageData}
                    alt="Картинка к теме выпуска"
                    className="mx-auto max-h-52 rounded-lg object-contain"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-secondary flex-1 py-1.5 text-xs"
                    >
                      Заменить картинку
                    </button>
                    <button
                      type="button"
                      onClick={() => setThemeImageData('')}
                      className="btn-danger px-3 py-1.5 text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Убрать
                    </button>
                  </div>
                </div>
              )}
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
                  <p className="mt-0.5 text-[11px] text-stone-500">Любой участник входит сразу без одобрения</p>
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
                  <p className="mt-0.5 text-[11px] text-stone-500">Вход только после одобрения админом</p>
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
                Если оставить даты пустыми, сработает стандартное расписание (приём до пятницы 12:00 МСК, голосование до субботы 12:00 МСК).
              </p>
            </div>

            {isFestival && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
                <p className="font-ui flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <Crown className="h-3.5 w-3.5 text-amber-600" />
                  Максимум работ от одного участника (тариф «Фестиваль»)
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 2, 3, 5].map((cnt) => (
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
              Разрешить авторам отключать рецензии на свои работы
            </label>

            <button onClick={handleCreateGame} disabled={!theme.trim() || creating || processingImg} className="btn-primary w-full">
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarPlus className="h-4 w-4" />}
              Запустить выпуск №{gameNumber}
            </button>
          </div>
        )}
      </div>

      <div className="card overflow-hidden border-amber-200">
        <button
          type="button"
          onClick={() => toggleSection('kids')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <Baby className="h-4 w-4 text-amber-600" />
            Список воспитанников группы
            {childrenList.length > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                {childrenList.length}
              </span>
            )}
          </span>
          {openSection === 'kids' ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openSection === 'kids' && (
          <div className="space-y-4 border-t border-stone-100 p-5">
            <p className="font-ui rounded-xl bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
              Загрузить фото работ детей можно прямо на вкладке <strong>«Текущий конкурс»</strong>. Здесь ведётся список группы и контроль представителей семьи.
            </p>

            <div className="space-y-2">
              <p className="font-ui text-xs font-medium text-stone-600">Добавить воспитанников (каждого с новой строки)</p>
              <textarea
                value={bulkChildrenText}
                onChange={(e) => setBulkChildrenText(e.target.value)}
                placeholder={'Иванов Саша\nПетрова Маша\nСидоров Коля'}
                rows={4}
                className="input resize-y text-xs"
              />
              <button
                type="button"
                onClick={() => void handleBulkAddChildren()}
                disabled={busy || !bulkChildrenText.trim()}
                className="btn-secondary w-full text-xs"
              >
                <UserPlus className="h-4 w-4 text-emerald-700" />
                Добавить в список группы
              </button>
            </div>

            {childrenList.length > 0 && (
              <div className="space-y-2 border-t border-stone-100 pt-3">
                <p className="font-ui text-xs font-medium text-stone-500">
                  Список группы ({childrenList.length}) и представители семьи:
                </p>
                {childrenList.map((child) => (
                  <div key={child.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-ui font-semibold text-stone-900">
                        {child.child_name}{' '}
                        <span className="font-normal text-stone-500">({child.reps_count}/2)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(() => adminDeleteChild(user.vk_id, groupId, child.id), 'Удалено из списка')
                        }
                        disabled={busy}
                        title="Удалить ребёнка из списка"
                        className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {child.representatives.length > 0 ? (
                      <div className="mt-1.5 space-y-1">
                        {child.representatives.map((rep) => (
                          <div key={rep.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1">
                            <a
                              href={`${VK_PROFILE_BASE}${rep.vk_id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-ui text-emerald-800 hover:underline"
                            >
                              {[rep.first_name, rep.last_name].filter(Boolean).join(' ') || `id${rep.vk_id}`}
                              {rep.relation ? ` · ${rep.relation}` : ''}
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  () => adminUnlinkRepresentative(user.vk_id, groupId, rep.id),
                                  'Представитель отвязан'
                                )
                              }
                              disabled={busy}
                              title="Отвязать представителя"
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-red-600 hover:bg-red-50"
                            >
                              <X className="h-3 w-3" />
                              Отвязать
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="font-ui mt-1 text-[11px] text-stone-400">Представители семьи ещё не выбрали</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('settings')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <Settings className="h-4 w-4 text-emerald-700" />
            Ссылка на сообщество или чат
          </span>
          {openSection === 'settings' ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openSection === 'settings' && (
          <div className="space-y-3 border-t border-stone-100 p-5">
            <div>
              <label className="font-ui mb-1 block text-xs font-medium text-stone-600">
                Ссылка для кнопки в верхней шапке приложения
              </label>
              <input
                value={chatUrl}
                onChange={(e) => setChatUrl(e.target.value)}
                placeholder="Вставьте ссылку на ваше сообщество или чат"
                maxLength={500}
                className="input"
              />
            </div>

            <button onClick={handleSaveSettings} disabled={savingSettings} className="btn-primary w-full">
              {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Сохранить ссылку
            </button>
          </div>
        )}
      </div>

      {cleanCurrentGame && (
        <div className="card overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection('tools')}
            className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
          >
            <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
              <BookOpen className="h-4 w-4 text-emerald-700" />
              Инструменты выпуска №{cleanCurrentGame.number}
            </span>
            {openSection === 'tools' ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
          </button>

          {openSection === 'tools' && (
            <div className="space-y-4 border-t border-stone-100 p-5">
              {phase === 'submission' && (
                <div className="space-y-2">
                  <p className="font-ui text-xs font-medium text-stone-500">Приглашение авторов и родителей</p>
                  <div className="flex gap-2">
                    <button onClick={handleSendInvite} className="btn-primary flex-1">
                      <Share2 className="h-4 w-4" />
                      Отправить приглашение
                    </button>
                    <button onClick={handleCopyInvite} className="btn-secondary">
                      <Copy className="h-4 w-4" />
                      Скопировать
                    </button>
                  </div>
                </div>
              )}

              {poems.length > 0 && (
                <div className="space-y-2">
                  <p className="font-ui text-xs font-medium text-stone-500">Сборник работ выпуска ({poems.length})</p>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={handleSendAnthology} className="btn-primary">
                      <Send className="h-4 w-4" />
                      Отправить сборник
                    </button>
                    <button onClick={handleCopyAnthology} className="btn-secondary">
                      <Copy className="h-4 w-4" />
                      Скопировать
                    </button>
                    <button onClick={handleDownloadAnthology} className="btn-secondary">
                      <Download className="h-4 w-4" />
                      Скачать .txt
                    </button>
                  </div>
                </div>
              )}

              {phase === 'results' && poems.length > 0 && (
                <div className="space-y-2">
                  <p className="font-ui text-xs font-medium text-stone-500">Публикация итогов</p>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={handlePostResultsWall} className="btn-primary">
                      <Share2 className="h-4 w-4" />
                      Опубликовать победителей на стене
                    </button>
                    <button onClick={handleCopyResultsList} className="btn-secondary">
                      <Copy className="h-4 w-4" />
                      Скопировать список голосов
                    </button>
                  </div>
                </div>
              )}

              {phase === 'submission' && !cleanCurrentGame.is_kids_contest && (
                <div className="space-y-2 border-t border-stone-100 pt-3">
                  <p className="font-ui text-xs font-medium text-stone-500">Добавить работу за участника</p>
                  <input
                    value={addAuthorRef}
                    onChange={(e) => setAddAuthorRef(e.target.value)}
                    placeholder="VK ID или ссылка на профиль"
                    className="input"
                  />
                  <input
                    value={addTitle}
                    onChange={(e) => setAddTitle(e.target.value)}
                    placeholder="Название (необязательно)"
                    maxLength={200}
                    className="input"
                  />
                  <textarea
                    value={addBody}
                    onChange={(e) => setAddBody(e.target.value)}
                    placeholder={terms.bodyPlaceholder}
                    rows={4}
                    maxLength={5000}
                    className="input resize-y"
                  />
                  <button
                    onClick={handleAdminAddPoem}
                    disabled={busy || !addAuthorRef.trim() || !addBody.trim()}
                    className="btn-secondary w-full"
                  >
                    Добавить работу
                  </button>
                </div>
              )}

              {phase === 'voting' && poems.length > 0 && (
                <div className="space-y-2 border-t border-stone-100 pt-3">
                  <p className="font-ui text-xs font-medium text-stone-500">Учёт голоса или рецензии читателя из беседы</p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={readerRef}
                      onChange={(e) => setReaderRef(e.target.value)}
                      placeholder="Имя или VK ID"
                      className="input col-span-2"
                    />
                    <input
                      type="number"
                      min={1}
                      max={poems.length}
                      value={readerPoemNumber}
                      onChange={(e) => setReaderPoemNumber(Math.max(1, Number(e.target.value)))}
                      placeholder="№"
                      className="input"
                    />
                  </div>
                  <button
                    onClick={handleReaderLike}
                    disabled={busy || !readerRef.trim()}
                    className="btn-secondary w-full"
                  >
                    <Heart className="h-4 w-4" />
                    Засчитать / снять голос за №{readerPoemNumber}
                  </button>
                  <div className="flex gap-2">
                    <input
                      value={readerReviewBody}
                      onChange={(e) => setReaderReviewBody(e.target.value)}
                      placeholder={`Рецензия к №${readerPoemNumber}…`}
                      maxLength={1000}
                      className="input flex-1"
                    />
                    <button
                      onClick={handleReaderReview}
                      disabled={busy || !readerReviewBody.trim()}
                      className="btn-secondary shrink-0 px-3"
                      aria-label="Добавить рецензию"
                    >
                      <MessageSquarePlus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('members')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <Users className="h-4 w-4 text-emerald-700" />
            Участники сообщества
            {pendingUsers.length > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                +{pendingUsers.length}
              </span>
            )}
          </span>
          {openSection === 'members' ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openSection === 'members' && (
          <div className="space-y-4 border-t border-stone-100 p-5">
            <div className="flex gap-2">
              <input
                value={approveRef}
                onChange={(e) => setApproveRef(e.target.value)}
                placeholder="Одобрить по VK ID или ссылке"
                className="input flex-1"
              />
              <button
                onClick={() =>
                  runAction(async () => {
                    await approveByVkId(user.vk_id, groupId, approveRef.trim());
                    setApproveRef('');
                  }, 'Участник добавлен и одобрен')
                }
                disabled={busy || !approveRef.trim()}
                className="btn-primary shrink-0 px-3.5 text-xs"
              >
                <UserPlus className="h-4 w-4" />
                Добавить
              </button>
            </div>

            {pendingUsers.length > 0 && (
              <div className="space-y-2">
                <p className="font-ui text-xs font-medium text-amber-800">Ожидают одобрения ({pendingUsers.length})</p>
                {pendingUsers.map((row) => (
                  <div key={row.vk_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2.5">
                    <a
                      href={`${VK_PROFILE_BASE}${row.vk_id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-ui flex min-w-0 items-center gap-2.5 text-sm font-medium text-stone-800 hover:underline"
                    >
                      {row.photo_url ? (
                        <img src={row.photo_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-200/80 text-xs font-bold text-amber-900">
                          {displayName(row).charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="truncate">{displayName(row)}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 text-stone-400" />
                    </a>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        onClick={() => runAction(() => approveUser(user.vk_id, groupId, row.vk_id), 'Заявка одобрена')}
                        disabled={busy}
                        className="btn-primary px-2.5 py-1 text-xs"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Одобрить
                      </button>
                      <button
                        onClick={() => runAction(() => rejectUser(user.vk_id, groupId, row.vk_id), 'Заявка отклонена')}
                        disabled={busy}
                        className="btn-danger px-2.5 py-1 text-xs"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Отклонить
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {loading ? (
              <p className="font-ui text-center text-xs text-stone-400">Загрузка…</p>
            ) : (
              <div className="space-y-2">
                {otherUsers.map((row) => {
                  const isMe = row.vk_id === user.vk_id;
                  return (
                    <div key={row.vk_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {row.photo_url ? (
                          <img src={row.photo_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                        ) : (
                          <span className="font-ui flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-900">
                            {displayName(row).charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <a
                            href={`${VK_PROFILE_BASE}${row.vk_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-ui flex items-center gap-1 text-sm font-medium text-stone-800 hover:underline"
                          >
                            <span className="truncate">{displayName(row)}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-stone-400" />
                          </a>
                          <p className="font-ui text-[11px] text-stone-500">
                            {roleLabel(row.role)} · {statusLabel(row.status)}
                          </p>
                        </div>
                      </div>
                      {!isMe && (
                        <div className="flex shrink-0 flex-wrap gap-1.5">
                          {row.status !== 'approved' ? (
                            <button
                              onClick={() => runAction(() => approveUser(user.vk_id, groupId, row.vk_id), 'Одобрен')}
                              disabled={busy}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                              Одобрить
                            </button>
                          ) : (
                            <button
                              onClick={() => runAction(() => blockUser(user.vk_id, groupId, row.vk_id), 'Заблокирован')}
                              disabled={busy}
                              className="btn-danger px-2.5 py-1 text-xs"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Заблокировать
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              onClick={() =>
                                runAction(
                                  () => setRole(user.vk_id, groupId, row.vk_id, row.role === 'admin' ? 'user' : 'admin'),
                                  row.role === 'admin' ? 'Права админа сняты' : 'Назначен админом'
                                )
                              }
                              disabled={busy}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              {row.role === 'admin' ? (
                                <>
                                  <ShieldOff className="h-3.5 w-3.5" />
                                  Снять админа
                                </>
                              ) : (
                                <>
                                  <Shield className="h-3.5 w-3.5" />
                                  Сделать админом
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="card overflow-hidden border-stone-200">
        <button
          type="button"
          onClick={() => toggleSection('support')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <LifeBuoy className="h-4 w-4 text-emerald-700" />
            Обратиться в техподдержку платформы
          </span>
          {openSection === 'support' ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openSection === 'support' && (
          <div className="space-y-3 border-t border-stone-100 p-5">
            <p className="font-ui text-xs text-stone-500">
              Задайте вопрос разработчику и владельцу платформы «Турнир талантов» или сообщите о пожелании.
            </p>
            <input
              value={supportSubject}
              onChange={(e) => setSupportSubject(e.target.value)}
              placeholder="Тема обращения (необязательно)"
              maxLength={120}
              className="input text-xs"
            />
            <textarea
              value={supportMessage}
              onChange={(e) => setSupportMessage(e.target.value)}
              placeholder="Опишите ваш вопрос или предложение…"
              rows={3}
              maxLength={1500}
              className="input resize-y text-xs"
            />

            <input
              ref={supportFileRef}
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const compressed = await compressImageFile(file, 900, 0.8);
                  setSupportImage(compressed);
                } catch {
                  onError('Не удалось прикрепить скриншот');
                } finally {
                  if (supportFileRef.current) supportFileRef.current.value = '';
                }
              }}
              className="hidden"
            />
            {!supportImage ? (
              <button
                type="button"
                onClick={() => supportFileRef.current?.click()}
                className="btn-secondary w-full justify-center text-xs"
              >
                <ImagePlus className="h-4 w-4 text-emerald-700" />
                Прикрепить скриншот (необязательно)
              </button>
            ) : (
              <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                <img src={supportImage} alt="Скриншот" className="mx-auto max-h-48 rounded-lg object-contain" />
                <button
                  type="button"
                  onClick={() => setSupportImage('')}
                  className="btn-danger w-full justify-center py-1 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Убрать скриншот
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={sendingTicket || !supportMessage.trim()}
              onClick={async () => {
                if (!supportMessage.trim() || sendingTicket) return;
                setSendingTicket(true);
                try {
                  await submitSupportTicket(user.vk_id, groupId, supportSubject, supportMessage, supportImage);
                  setSupportSubject('');
                  setSupportMessage('');
                  setSupportImage('');
                  void loadMyTickets();
                  onSuccess('Обращение отправлено в техподдержку платформы');
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Не удалось отправить обращение');
                } finally {
                  setSendingTicket(false);
                }
              }}
              className="btn-primary w-full text-xs"
            >
              {sendingTicket ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Отправить в техподдержку
            </button>

            {myTickets.length > 0 && (
              <div className="space-y-2 border-t border-stone-100 pt-3">
                <p className="font-ui text-xs font-semibold text-stone-700">Мои обращения ({myTickets.length})</p>
                {myTickets.map((t) => (
                  <div key={t.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-ui font-semibold text-stone-800">{t.subject || 'Обращение в поддержку'}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          t.status === 'resolved'
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {t.status === 'resolved' ? 'Выполнено' : 'На рассмотрении'}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-stone-600">{t.message}</p>
                    {t.admin_reply && (
                      <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-emerald-950">
                        <span className="font-ui font-semibold">Ответ техподдержки:</span> {t.admin_reply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {paywallOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-4 sm:items-center" onClick={() => setPaywallOpen(false)}>
          <div className="card w-full max-w-md p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Crown className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold text-stone-900">Нужна подписка</h3>
            <p className="font-ui mt-2 text-sm text-stone-600">{paywallMessage}</p>
            <button onClick={() => setPaywallOpen(false)} className="btn-primary mt-5 w-full">
              Выбрать тариф
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
