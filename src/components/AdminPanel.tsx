import {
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
  Loader2,
  MessageSquarePlus,
  Send,
  Settings,
  Share2,
  Shield,
  ShieldOff,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  adminAddPoem,
  adminAddReviewAs,
  adminToggleLikeAs,
  approveByVkId,
  approveUser,
  blockUser,
  createGame,
  getCommunitySettings,
  getSubscriptionState,
  listUsers,
  rejectUser,
  saveCommunitySettings,
  setRole,
} from '@/lib/api';
import type { SubscriptionState } from '@/lib/api';
import { FORMAT_OPTIONS, termsFor } from '@/lib/terms';
import { buildAnthologyText, buildInvitationText, buildResultsListText, buildResultsText } from '@/lib/texts';
import { displayName, roleLabel, statusLabel } from '@/lib/types';
import type { AccessMode, AdminUserRow, ContestFormat, CurrentUser, Game, Phase, Poem } from '@/lib/types';
import { sendText, shareResult, shareToChat } from '@/lib/vk';
import { SubscriptionBlock } from './SubscriptionBlock';

const APP_BASE_URL = 'https://vk.ru';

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

type AdminSection = 'settings' | 'tools' | 'create' | 'members' | null;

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

  // Настройки сообщества (ссылка на группу/чат)
  const [format, setFormat] = useState<ContestFormat>('poetry');
  const [accessMode, setAccessMode] = useState<AccessMode>('closed');
  const [chatUrl, setChatUrl] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Форма создания нового выпуска
  const [gameNumber, setGameNumber] = useState(() => (currentGame ? currentGame.number + 1 : 1));
  const [theme, setTheme] = useState('');
  const [gameFormat, setGameFormat] = useState<ContestFormat>('poetry');
  const [gameAccessMode, setGameAccessMode] = useState<AccessMode>('closed');
  const [allowDisableReviews, setAllowDisableReviews] = useState(true);
  const [maxPoemsPerAuthor, setMaxPoemsPerAuthor] = useState<number>(3);
  const [submissionDeadline, setSubmissionDeadline] = useState('');
  const [votingDeadline, setVotingDeadline] = useState('');
  const [creating, setCreating] = useState(false);

  const [approveRef, setApproveRef] = useState('');

  const [addAuthorRef, setAddAuthorRef] = useState('');
  const [addTitle, setAddTitle] = useState('');
  const [addBody, setAddBody] = useState('');

  const [readerRef, setReaderRef] = useState('');
  const [readerPoemNumber, setReaderPoemNumber] = useState(1);
  const [readerReviewBody, setReaderReviewBody] = useState('');

  const [openSection, setOpenSection] = useState<AdminSection>('create');
  const toggleSection = (key: Exclude<AdminSection, null>) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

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
  }, [loadUsers, loadSettings, loadSubscription]);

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

  const handleCreateGame = async () => {
    if (!theme.trim() || creating) return;
    setCreating(true);
    try {
      const subIso = isFestival && submissionDeadline ? new Date(submissionDeadline).toISOString() : null;
      const voteIso = isFestival && votingDeadline ? new Date(votingDeadline).toISOString() : null;

      await createGame(
        user.vk_id,
        groupId,
        gameNumber,
        theme.trim(),
        allowDisableReviews,
        gameFormat,
        gameAccessMode,
        isFestival ? maxPoemsPerAuthor : 3,
        subIso,
        voteIso
      );
      setFormat(gameFormat);
      setAccessMode(gameAccessMode);
      setTheme('');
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
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setBusy(false);
    }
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
    if (!currentGame) return '';
    return buildAnthologyText(currentGame, poems);
  };

  const handleCopyAnthology = async () => {
    const text = buildAnthology();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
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
      onSuccess(result === 'shared' ? 'Сборник отправлен' : 'Сборник скопирован — вставьте его');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось отправить');
    }
  };

  const handleDownloadAnthology = () => {
    const text = buildAnthology();
    if (!text || !currentGame) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vypusk-${currentGame.number}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePostResultsWall = async () => {
    if (!currentGame) return;
    try {
      const result = await shareResult(buildResultsText(currentGame, poems));
      if (result === 'copied') onSuccess('Текст итогов скопирован — вставьте его в запись');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось опубликовать');
    }
  };

  const handleCopyResultsList = async () => {
    if (!currentGame) return;
    try {
      await navigator.clipboard.writeText(buildResultsListText(currentGame, poems));
      onSuccess('Список итогов скопирован');
    } catch {
      onError('Не удалось скопировать');
    }
  };

  const appShareLink = groupId > 0 ? `${APP_BASE_URL}?vk_group_id=${groupId}` : APP_BASE_URL;

  const handleSendInvite = async () => {
    if (!currentGame) return;
