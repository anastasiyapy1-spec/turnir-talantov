import {
  Archive,
  BookMarked,
  Clock,
  Crown,
  ExternalLink,
  Feather,
  Lock,
  MessageSquare,
  LogOut,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AppTopBar } from './components/AppTopBar';
import { AuthorCollection } from './components/AuthorCollection';
import { ClubChat } from './components/ClubChat';
import { ConnectCommunity, loadSavedGroups, rememberConnectedGroup } from './components/ConnectCommunity';
import { Countdown } from './components/Countdown';
import { EmptyState } from './components/EmptyState';
import { GamesArchive } from './components/GamesArchive';
import { KidsSelectorBanner } from './components/KidsSelectorBanner';
import { OnboardingModal } from './components/OnboardingModal';
import { PoemCard } from './components/PoemCard';
import { SubmitPoemForm } from './components/SubmitPoemForm';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { Toast, type ToastMessage } from './components/Toast';
import { WelcomeSetup } from './components/WelcomeSetup';
import { WinnersBlock } from './components/WinnersBlock';
import { ensureMembership, getAppState, registerOrLogin, setNotificationSubscription } from './lib/api';
import { computeWinners, formatMsk, PHASE_LABELS, phaseOfGame } from './lib/phase';
import { termsFor } from './lib/terms';
import { buildInvitationText } from './lib/texts';
import { parseGameTheme } from './lib/themeImage';
import { displayName, plural } from './lib/types';
import type { AppState, CurrentUser, PersonInfo, Poem } from './lib/types';
import { fetchGroupsInfoByIds, getVkLaunchContext, shareToChat, subscribeToFragmentGroup, toggleVkNotifications } from './lib/vk';

const USER_STORAGE_KEY = 'poetry_contest_user_v1';
const LAST_GAME_KEY = 'poetry_contest_last_game_id';
const THEME_STORAGE_KEY = 'turnir_theme_v1';
const ONBOARDING_KEY = 'turnir_onboarding_seen_v2';
const SAVED_NAMES_KEY = 'turnir_connected_names_v1';
const SUPER_ADMIN_VK_ID = '18912302';
const APP_SHARE_BASE = ['https://vk.ru', 'app54945253'].join('/');

type Tab = 'game' | 'club' | 'archive' | 'collection' | 'manage' | 'platform';
type ThemeMode = 'light' | 'dark';

function loadSavedTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function loadLocalCommunityName(gid: number): string {
  if (gid <= 0) return '';
  try {
    const raw = localStorage.getItem(SAVED_NAMES_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as Record<number, string>;
    return parsed?.[gid] || '';
  } catch {
    return '';
  }
}

function loadSavedDiplomaSigner(gid: number): string {
  if (gid <= 0) return '';
  try {
    return localStorage.getItem(`diploma_signer_name_${gid}`) || '';
  } catch {
    return '';
  }
}

function loadSavedUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CurrentUser;
    if (!parsed || typeof parsed.vk_id !== 'string' || !parsed.vk_id) return null;
    return {
      vk_id: parsed.vk_id,
      first_name: parsed.first_name ?? '',
      last_name: parsed.last_name ?? '',
      photo_url: parsed.photo_url ?? null,
    };
  } catch {
    return null;
  }
}

function saveUser(user: CurrentUser | null) {
  try {
    if (user) localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function App() {
  const [user, setUser] = useState<CurrentUser | null>(() => loadSavedUser());
  const [groupId, setGroupId] = useState<number>(0);
  const [groupTitle, setGroupTitle] = useState<string>('');
  const [diplomaSignerName, setDiplomaSignerName] = useState<string>('');
  const [isGroupAdmin, setIsGroupAdmin] = useState<boolean>(false);
  const [isVkLaunch, setIsVkLaunch] = useState<boolean>(true);
  const [vkChecking, setVkChecking] = useState(true);
  const [vkInput, setVkInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<Tab>('game');
  const [editingPoem, setEditingPoem] = useState<Poem | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [viewedAuthor, setViewedAuthor] = useState<PersonInfo | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [setupSkipped, setSetupSkipped] = useState(false);
  const [testStandEntered, setTestStandEntered] = useState(false);
  const [inspectMode, setInspectMode] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => loadSavedTheme());
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [notifBusy, setNotifBusy] = useState(false);

  const handleCloseOnboarding = () => {
    setOnboardingOpen(false);
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (groupId <= 0) {
      setGroupTitle('');
      setDiplomaSignerName('');
      return;
    }
    setDiplomaSignerName(loadSavedDiplomaSigner(groupId));
    const localName = loadLocalCommunityName(groupId);
    if (localName) setGroupTitle(localName);

    if (groupId >= 800000000) {
      if (!localName) setGroupTitle(`Клуб / группа №${groupId}`);
      return;
    }
    void fetchGroupsInfoByIds([groupId]).then((info) => {
      if (info[groupId]?.name) {
        setGroupTitle(info[groupId].name);
        rememberConnectedGroup(groupId, info[groupId].name);
      } else if (!localName) {
        setGroupTitle('');
      }
    });
  }, [groupId]);

  const isKidsContest = Boolean(groupId > 0 && state?.game?.is_kids_contest);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-sunny', 'theme-creative');
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (isKidsContest) {
      root.classList.add('theme-sunny');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme, isKidsContest]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const notifyError = useCallback((text: string) => setToast({ kind: 'error', text }), []);
  const notifySuccess = useCallback((text: string) => setToast({ kind: 'success', text }), []);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ctx = await getVkLaunchContext();
        if (cancelled) return;
        const savedList = loadSavedGroups();
        const effectiveGroupId = ctx.groupId > 0 ? ctx.groupId : savedList.length === 1 ? savedList[0] : 0;
        const effectiveAdmin = ctx.groupId > 0 ? ctx.isGroupAdmin : false;
        if (ctx.groupId > 0) rememberConnectedGroup(ctx.groupId);
        setGroupId(effectiveGroupId);
        setIsGroupAdmin(effectiveAdmin);
        setIsVkLaunch(ctx.isVkLaunch);

        if (ctx.profile) {
          await registerOrLogin(ctx.profile);
          await ensureMembership(ctx.profile.vk_id, effectiveGroupId, effectiveAdmin);
          if (cancelled) return;
          setUser(ctx.profile);
          saveUser(ctx.profile);
        } else if (loadSavedUser()) {
          const saved = loadSavedUser()!;
          await registerOrLogin(saved);
          await ensureMembership(saved.vk_id, effectiveGroupId, effectiveAdmin);
        }
      } catch (err) {
        if (!cancelled) notifyError(err instanceof Error ? err.message : 'Ошибка входа');
      } finally {
        if (!cancelled) setVkChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [notifyError]);

  useEffect(() => {
    if (!user) return;
    return subscribeToFragmentGroup((newGroupId) => {
      rememberConnectedGroup(newGroupId);
      setInspectMode(false);
      setGroupId(newGroupId);
      setIsGroupAdmin(false);
      setSetupSkipped(false);
      setTab('game');
      setViewedAuthor(null);
      setEditingPoem(null);
      setSubmitOpen(false);
      void ensureMembership(user.vk_id, newGroupId, false).then(() =>
        getAppState(user.vk_id, newGroupId).then(setState).catch(() => {})
      );
    });
  }, [user]);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const next = await getAppState(user.vk_id, groupId);
      setState(next);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Не удалось загрузить данные');
    } finally {
      setLoading(false);
    }
  }, [user, groupId, notifyError]);

  useEffect(() => {
    if (user && !vkChecking) {
      void refresh();
    }
  }, [user, vkChecking, refresh]);

  const handleToggleNotifications = async () => {
    if (!user || notifBusy || groupId <= 0) return;
    const nextState = !(state?.notifications_enabled === true);
    setNotifBusy(true);
    try {
      const allowed = await toggleVkNotifications(nextState);
      await setNotificationSubscription(user.vk_id, allowed);
      notifySuccess(
        allowed
          ? `Уведомления о новых выпусках и итогах «${groupTitle || 'этого конкурса'}» включены`
          : 'Уведомления отключены'
      );
      void refresh();
    } catch {
      notifyError('Не удалось изменить настройку уведомлений');
    } finally {
      setNotifBusy(false);
    }
  };

  const prevPhaseRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || vkChecking || !state || (state.me_status !== 'approved' && !inspectMode)) return;
    if (editingPoem || submitOpen || tab !== 'game' || viewedAuthor) return;
    const id = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 25000);
    return () => window.clearInterval(id);
  }, [user, vkChecking, state, refresh, editingPoem, submitOpen, tab, viewedAuthor, inspectMode]);

  const livePhase = useMemo(() => {
    if (!state || !state.game) return 'no_game' as const;
    return phaseOfGame(state.game, nowMs);
  }, [state, nowMs]);

  useEffect(() => {
    if (prevPhaseRef.current && prevPhaseRef.current !== livePhase) {
      void refresh();
    }
    prevPhaseRef.current = livePhase;
  }, [livePhase, refresh]);

  const parsedGameTheme = useMemo(() => (state?.game ? parseGameTheme(state.game.theme) : null), [state?.game?.theme]);
  const cleanGame = useMemo(
    () => (state?.game && parsedGameTheme ? { ...state.game, theme: parsedGameTheme.title } : null),
    [state?.game, parsedGameTheme]
  );

  const handleInviteMainScreen = async () => {
    if (!cleanGame) return;
    const shareLink = groupId > 0 ? `${APP_SHARE_BASE}#group=${groupId}` : APP_SHARE_BASE;
    let communityName: string | undefined = groupTitle || undefined;
    if (!communityName && groupId > 0 && groupId < 800000000) {
      const info = await fetchGroupsInfoByIds([groupId]).catch(() => ({}));
      communityName = info[groupId]?.name;
    }
    const text = buildInvitationText(cleanGame, shareLink, {
      communityName,
      organizerName: diplomaSignerName || (state?.is_admin && user ? displayName(user) : undefined),
      groupId,
    });
    try {
      const result = await shareToChat(text, shareLink);
      if (result === 'copied') {
        notifySuccess('Приглашение готово к отправке и скопировано в буфер обмена');
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Не удалось отправить приглашение');
    }
  };

  const winners = useMemo(() => {
    if (!state || livePhase !== 'results') return [];
    return computeWinners(state.poems);
  }, [state, livePhase]);

  const winnerPlaceByPoemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of winners) {
      for (const p of w.poems) map.set(p.id, w.place);
    }
    return map;
  }, [winners]);

  const orderedPoems = useMemo(() => {
    const list = Array.isArray(state?.poems) ? state.poems : [];
    if (livePhase !== 'results') return list;
    return [...list].sort((a, b) => b.likes_count - a.likes_count || a.number - b.number);
  }, [state, livePhase]);

  const currentGameInfo = useMemo(
    () => (cleanGame ? { number: cleanGame.number, theme: cleanGame.theme } : null),
    [cleanGame?.number, cleanGame?.theme]
  );

  useEffect(() => {
    if (!state || !state.game) return;
    const lastSeen = localStorage.getItem(LAST_GAME_KEY);
    if (lastSeen && lastSeen !== state.game.id) {
      setEditingPoem(null);
      setSubmitOpen(false);
      setViewedAuthor(null);
    }
    localStorage.setItem(LAST_GAME_KEY, state.game.id);
  }, [state]);

  const handleManualLogin = async () => {
    if (authBusy) return;
    const cleaned = vkInput
      .trim()
      .replace(/^https?:\/\/(m\.)?vk\.com\/id/i, '')
      .replace(/^id/i, '');
    if (!/^\d+$/.test(cleaned)) {
      notifyError('Введите числовой VK ID (например, 123456789)');
      return;
    }
    const parts = nameInput.trim().split(/\s+/).filter(Boolean);
    const first_name = parts[0] ?? 'Участник';
    const last_name = parts.slice(1).join(' ');
    setAuthBusy(true);
    try {
      const profile: CurrentUser = { vk_id: cleaned, first_name, last_name, photo_url: null };
      await registerOrLogin(profile);
      await ensureMembership(profile.vk_id, groupId, isGroupAdmin);
      setUser(profile);
      saveUser(profile);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Ошибка входа');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setState(null);
    setTab('game');
    setEditingPoem(null);
    setSubmitOpen(false);
    setViewedAuthor(null);
    saveUser(null);
  };

  const handleReturnToStart = () => {
    setGroupId(0);
    setInspectMode(false);
    setTestStandEntered(false);
    setTab('game');
    setViewedAuthor(null);
    setEditingPoem(null);
    setSubmitOpen(false);
  };

  if (vkChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="text-center">
          <Feather className="mx-auto h-8 w-8 animate-pulse text-emerald-800" />
          <p className="font-ui mt-3 text-sm text-stone-500">Загрузка…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
        <Toast message={toast} onClose={() => setToast(null)} />
        <div className="card w-full max-w-md p-7">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-800 text-white">
            <Feather className="h-6 w-6" />
          </div>
          <h1 className="text-center text-2xl font-semibold text-stone-900">Турнир талантов</h1>
          <p className="font-ui mt-1 text-center text-sm text-stone-500">Творческие конкурсы в сообществах ВКонтакте</p>
          <div className="mt-6 space-y-3">
            <div>
              <label className="font-ui mb-1.5 block text-sm font-medium text-stone-700" htmlFor="vk-id">
                Ваш VK ID
              </label>
              <input
                id="vk-id"
                value={vkInput}
                onChange={(e) => setVkInput(e.target.value)}
                placeholder="Например: 123456789"
                className="input"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleManualLogin();
                }}
              />
            </div>
            <div>
              <label className="font-ui mb-1.5 block text-sm font-medium text-stone-700" htmlFor="vk-name">
                Имя и фамилия
              </label>
              <input
                id="vk-name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Анна Ахматова"
                className="input"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleManualLogin();
                }}
              />
            </div>
            <button type="button" onClick={() => void handleManualLogin()} disabled={authBusy} className="btn-primary w-full">
              {authBusy ? 'Входим…' : 'Войти'}
            </button>
          </div>
          <p className="font-ui mt-4 text-center text-xs leading-relaxed text-stone-400">
            В мини-приложении ВКонтакте профиль подхватывается автоматически.
          </p>
        </div>
      </div>
    );
  }

  const isAdmin = state?.is_admin === true && !inspectMode;
  const isSuperAdmin = state?.is_super_admin === true || user.vk_id === SUPER_ADMIN_VK_ID;
  const effectivePlan = state?.effective_plan ?? 'free_trial';
  const collectionAndArchiveLocked = effectivePlan === 'club' && !inspectMode;

  const status = inspectMode ? 'approved' : state?.me_status;
  const pendingCount = state?.users_summary?.pending ?? 0;
  const community = state?.community;
  const activeFormat = state?.game?.format ?? community?.format ?? 'poetry';
  const terms = termsFor(activeFormat);
  const poemsList = Array.isArray(state?.poems) ? state.poems : [];
  const myPoems = poemsList.filter((p) => p.is_mine);
  const maxPerAuthor = state?.game?.max_poems_per_author ?? 3;
  const reviewBannedByMe = myPoems.some((p) => p.reviews_disabled);
  const showConnectScreen = groupId === 0 && !testStandEntered && tab !== 'platform';
  const showWelcomeSetup = Boolean(
    state && !showConnectScreen && !inspectMode && isAdmin && community && !community.initialized && !setupSkipped
  );

  const isVirtualClub = groupId >= 800000000;
  const rawChatUrl = community?.chat_url?.trim() ?? '';
  const defaultGroupHref = groupId > 0 && !isVirtualClub ? `${['https://vk.com', 'club'].join('/')}${groupId}` : '';
  const headerChatHref = rawChatUrl
    ? /^https?:\/\//i.test(rawChatUrl)
      ? rawChatUrl
      : `https://${rawChatUrl}`
    : defaultGroupHref;

  const handleCommunityButtonClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!headerChatHref) {
      e.preventDefault();
      notifyError(
        isAdmin
          ? 'Ссылка на сообщество или чат не указана. Заполните её во вкладке «Управление» → «Ссылка на сообщество или чат».'
          : 'Организатор ещё не указал ссылку на сообщество или чат в настройках.'
      );
    }
  };

  const renderClubLockedCard = (featureTitle: string, description: string) => (
    <div className="card p-7 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
        <Lock className="h-5 w-5" />
      </div>
      <h2 className="text-lg font-semibold text-stone-900">{featureTitle}</h2>
      <p className="font-ui mx-auto mt-2 max-w-sm text-sm leading-relaxed text-stone-500">{description}</p>
      {isAdmin ? (
        <button type="button" onClick={() => setTab('manage')} className="btn-primary mt-5 inline-flex">
          <Crown className="h-4 w-4" />
          <span>Перейти на тариф «Фестиваль»</span>
        </button>
      ) : (
        <p className="font-ui mt-4 text-xs text-stone-400">
          Раздел доступен в сообществах на тарифе «Фестиваль».
        </p>
      )}
    </div>
  );

  const resolvedOrganizerName = diplomaSignerName || (isAdmin ? displayName(user) : undefined);

  return (
    <div className="min-h-screen bg-stone-50 pb-12">
      <Toast message={toast} onClose={() => setToast(null)} />
      {onboardingOpen && <OnboardingModal onClose={handleCloseOnboarding} />}

      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 py-3 pl-4 pr-24 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <Feather className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="block truncate text-base font-semibold text-stone-900">Турнир талантов</span>
                {groupId > 0 && (
                  <a
                    href={headerChatHref || '#'}
                    target={headerChatHref ? '_blank' : undefined}
                    rel={headerChatHref ? 'noreferrer' : undefined}
                    onClick={handleCommunityButtonClick}
                    aria-label="Перейти в сообщество"
                    title={groupTitle ? `Площадка: ${groupTitle}` : 'Перейти в сообщество'}
                    className="font-ui inline-flex max-w-[175px] shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 sm:max-w-[240px]"
                  >
                    <span className="truncate">{groupTitle || `club${groupId}`}</span>
                    {headerChatHref && <ExternalLink className="h-3 w-3 shrink-0" />}
                  </a>
                )}
              </div>
              <span className="font-ui block truncate text-xs text-stone-500">
                {displayName(user)}
                {inspectMode ? ' · Просмотр инкогнито' : isAdmin ? ' · Админ' : ''}
              </span>
            </div>
          </div>

          {!isVkLaunch && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Выйти"
              title="Сменить аккаунт"
              className="rounded-xl p-2 text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>

        {(status === 'approved' || isSuperAdmin) && !showWelcomeSetup && !showConnectScreen && (
          <nav className="mx-auto flex max-w-2xl flex-wrap gap-1 px-4 pb-2.5">
            <button
              type="button"
              onClick={() => {
                setTab('game');
                setViewedAuthor(null);
              }}
              className={`font-ui inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                tab === 'game' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Текущий конкурс</span>
            </button>
                        {groupId > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTab('club');
                  setViewedAuthor(null);
                }}
                className={`font-ui inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                  tab === 'club' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Клуб</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTab('archive');
                setViewedAuthor(null);
              }}
              className={`font-ui inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                tab === 'archive' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Архив</span>
              {collectionAndArchiveLocked && <Lock className="h-3 w-3 opacity-70" />}
            </button>
            {!inspectMode && (
              <button
                type="button"
                onClick={() => {
                  setTab('collection');
                  setViewedAuthor(null);
                }}
                className={`font-ui inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                  tab === 'collection' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <BookMarked className="h-3.5 w-3.5" />
                <span>Мой сборник</span>
                {collectionAndArchiveLocked && <Lock className="h-3 w-3 opacity-70" />}
              </button>
            )}
            {isAdmin && (
                           <button
                type="button"
                onClick={() => {
                  setTab('manage');
                  setViewedAuthor(null);
                }}
                className={`font-ui relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                  tab === 'manage' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Управление</span>
                {pendingCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-xs font-semibold ${
                      tab === 'manage' ? 'bg-white text-emerald-900' : 'bg-amber-500 text-white'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            )}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setTab('platform');
                  setViewedAuthor(null);
                }}
                className={`font-ui inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                  tab === 'platform' ? 'bg-amber-600 text-white' : 'text-amber-900 hover:bg-amber-50'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Платформа</span>
              </button>
            )}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pt-4">
        <AppTopBar
          showSwitch={Boolean(groupId) || testStandEntered || tab === 'platform'}
          showCreateOwn={Boolean(groupId) && !showConnectScreen}
          showNotifications={Boolean(groupId) && !showConnectScreen}
          notificationsEnabled={state?.notifications_enabled === true}
          notifBusy={notifBusy}
          loading={loading}
          theme={theme}
          groupTitle={groupTitle}
          onSwitch={handleReturnToStart}
          onCreateOwn={handleReturnToStart}
          onRefresh={() => void refresh()}
          onToggleNotifications={() => void handleToggleNotifications()}
          onToggleTheme={toggleTheme}
        />

        {inspectMode && Boolean(groupId) && (
          <div className="font-ui flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <span>
              Режим просмотра инкогнито: {groupTitle || `club${groupId}`} (вы не числитесь в участниках)
            </span>
            <button
              type="button"
              onClick={() => {
                setInspectMode(false);
                setGroupId(0);
                setTab('platform');
              }}
              className="font-semibold underline"
            >
              Выйти
            </button>
          </div>
        )}

        {showConnectScreen ? (
          <ConnectCommunity
            vkId={user.vk_id}
            isSuperAdmin={isSuperAdmin}
            onConnected={async (newGroupId) => {
              await ensureMembership(user.vk_id, newGroupId, true);
              setInspectMode(false);
              setGroupId(newGroupId);
              setIsGroupAdmin(true);
              setSetupSkipped(false);
              setTab('game');
              const next = await getAppState(user.vk_id, newGroupId);
              setState(next);
              const createdName = loadLocalCommunityName(newGroupId);
              notifySuccess(createdName ? `Площадка «${createdName}» создана!` : `Сообщество club${newGroupId} подключено!`);
            }}
            onOpenExisting={async (existingGroupId, asAdmin) => {
              await ensureMembership(user.vk_id, existingGroupId, asAdmin);
              setInspectMode(false);
              setGroupId(existingGroupId);
              setIsGroupAdmin(asAdmin);
              setSetupSkipped(false);
              setTab('game');
              const next = await getAppState(user.vk_id, existingGroupId);
              setState(next);
            }}
            onOpenTestStand={() => setTestStandEntered(true)}
            onOpenPlatform={() => setTab('platform')}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            onError={notifyError}
          />
        ) : !state ? (
          <div className="card space-y-2 p-8 text-center">
            <p className="font-ui text-sm text-stone-500">Загрузка конкурса…</p>
            {toast && <p className="font-ui text-xs text-rose-500">{toast.text}</p>}
            <button type="button" onClick={() => void refresh()} className="btn-secondary mx-auto text-xs">
              Повторить запрос
            </button>
          </div>
        ) : showWelcomeSetup && community ? (
          <WelcomeSetup
            user={user}
            groupId={groupId}
            initialFormat={community.format}
            initialAccessMode={community.access_mode}
            initialChatUrl={community.chat_url}
            onCompleted={() => {
              setSetupSkipped(true);
              setTab('manage');
              void refresh();
            }}
            onError={notifyError}
            onSuccess={notifySuccess}
          />
        ) : tab === 'platform' && isSuperAdmin ? (
          <SuperAdminPanel
            vkId={user.vk_id}
            onInspectGroup={(targetGid) => {
              setInspectMode(true);
              setGroupId(targetGid);
              setTab('game');
              setViewedAuthor(null);
            }}
            onError={notifyError}
            onSuccess={notifySuccess}
          />
        ) : status === 'pending' ? (
          <div className="card p-8 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
              <Clock className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-semibold text-stone-900">Заявка на рассмотрении</h2>
            <p className="font-ui mx-auto mt-2 max-w-sm text-sm leading-relaxed text-stone-500">
              Доступ в этот закрытый клуб открывает администратор сообщества. Если администратор уже одобрил вас — нажмите «Обновить» наверху.
            </p>
            <p className="font-ui mt-4 text-xs text-stone-400">Ваш VK ID: {user.vk_id}</p>
          </div>
        ) : status === 'rejected' ? (
          <div className="card p-8 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-700">
              <UserX className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-semibold text-stone-900">Доступ закрыт</h2>
            <p className="font-ui mx-auto mt-2 max-w-sm text-sm leading-relaxed text-stone-500">
              Ваша заявка отклонена или доступ ограничен администратором. Обратитесь к организатору конкурса.
            </p>
          </div>
        ) : tab === 'manage' && isAdmin ? (
          <AdminPanel
            user={user}
            groupId={groupId}
            currentGame={state.game}
            phase={livePhase}
            poems={state.poems}
            onRefresh={() => void refresh()}
            onError={notifyError}
            onSuccess={notifySuccess}
            onDiplomaSignerChange={setDiplomaSignerName}
          />
           ) : tab === 'club' ? (
       <ClubChat
         groupId={groupId}
         groupTitle={groupTitle}
         user={user}
         isAdmin={isAdmin}
         onError={notifyError}
       />
        ) : tab === 'archive' ? (
          collectionAndArchiveLocked ? (
            renderClubLockedCard(
              'Архив прошедших выпусков',
              'На тарифе «Клубный» архив прошлых сезонов недоступен. Перейдите на тариф «Фестиваль», чтобы открыть полную историю выпусков, победителей и рецензий.'
            )
          ) : (
            <GamesArchive
              user={user}
              groupId={groupId}
              groupTitle={groupTitle}
              isAdmin={isAdmin}
              onOpenAuthor={setViewedAuthor}
              onError={notifyError}
            />
          )
        ) : tab === 'collection' ? (
          collectionAndArchiveLocked ? (
            renderClubLockedCard(
              'Мой сборник произведений',
              'Персональный сборник всех произведений автора с экспортом в файл доступен на тарифе «Фестиваль».'
            )
          ) : (
            <AuthorCollection
              viewerVkId={user.vk_id}
              groupId={groupId}
              groupTitle={groupTitle}
              format={activeFormat}
              author={user}
              currentGame={currentGameInfo}
              currentPoems={poemsList}
              isSelf={true}
              onBack={() => setTab('game')}
              onError={notifyError}
              onSuccess={notifySuccess}
            />
          )
        ) : viewedAuthor ? (
          collectionAndArchiveLocked ? (
            renderClubLockedCard(
              'Сборник автора',
              'Просмотр сборников авторов сообщества доступен на тарифе «Фестиваль».'
            )
          ) : (
            <AuthorCollection
              viewerVkId={user.vk_id}
              groupId={groupId}
              groupTitle={groupTitle}
              format={activeFormat}
              author={viewedAuthor}
              currentGame={currentGameInfo}
              currentPoems={poemsList}
              isSelf={viewedAuthor.vk_id === user.vk_id}
              onBack={() => setViewedAuthor(null)}
              onError={notifyError}
              onSuccess={notifySuccess}
            />
          )
        ) : !cleanGame ? (
          <EmptyState
            title="Конкурс ещё не начался"
            description={
              isAdmin
                ? 'Создайте новый выпуск во вкладке «Управление», чтобы открыть приём работ.'
                : 'Организатор скоро объявит новый выпуск — загляните чуть позже.'
            }
          />
        ) : (
          <div className="space-y-5">
            <section className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="font-ui text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    {groupTitle ? `${groupTitle} · ` : ''}Выпуск №{cleanGame.number} · {terms.formatName}
                    {cleanGame.is_kids_contest && ' · Детский конкурс'}
                  </span>
                  <h1 className="mt-1 text-2xl font-semibold leading-snug text-stone-900">«{cleanGame.theme}»</h1>
                </div>
                <span
                  className={`font-ui rounded-full px-3 py-1 text-xs font-medium ${
                    livePhase === 'submission'
                      ? 'bg-emerald-50 text-emerald-800'
                      : livePhase === 'voting'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-stone-100 text-stone-700'
                  }`}
                >
                  {PHASE_LABELS[livePhase]}
                </span>
              </div>

              {parsedGameTheme?.imageUrl && (
                <div className="mt-3.5">
                  <a
                    href={parsedGameTheme.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                  >
                    <img
                      src={parsedGameTheme.imageUrl}
                      alt={cleanGame.theme}
                      className="mx-auto max-h-80 w-full object-contain"
                    />
                  </a>
                </div>
              )}

              {livePhase === 'submission' && (
                <div className="mt-4">
                  <Countdown
                    targetIso={cleanGame.submission_deadline}
                    label="До конца приёма работ"
                    sublabel={`Окончание: ${formatMsk(cleanGame.submission_deadline)}`}
                    nowMs={nowMs}
                  />
                </div>
              )}

              {livePhase === 'voting' && (
                <div className="mt-4">
                  <Countdown
                    targetIso={cleanGame.voting_deadline}
                    label="До подведения итогов"
                    sublabel={`Итоги: ${formatMsk(cleanGame.voting_deadline)}`}
                    nowMs={nowMs}
                  />
                </div>
              )}

              {livePhase === 'results' && (
                <p className="font-ui mt-3 text-xs text-stone-500">
                  Итоги подведены {formatMsk(cleanGame.voting_deadline)} — имена авторов раскрыты.
                </p>
              )}

              {livePhase !== 'results' && (
                <div className="mt-4 border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    onClick={() => void handleInviteMainScreen()}
                    className="btn-secondary w-full justify-center py-2 text-xs"
                  >
                    <Share2 className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Пригласить в конкурс</span>
                  </button>
                </div>
              )}
            </section>

            {cleanGame.is_kids_contest && livePhase !== 'results' && !inspectMode && (
              <KidsSelectorBanner
                vkId={user.vk_id}
                groupId={groupId}
                isAdmin={isAdmin}
                isSubmissionPhase={livePhase === 'submission'}
                allowParentSubmissions={cleanGame.allow_parent_submissions === true}
                gameNumber={cleanGame.number}
                myChildren={state.my_children ?? []}
                onSelected={() => void refresh()}
                onError={notifyError}
                onSuccess={notifySuccess}
              />
            )}

            {livePhase === 'submission' && !cleanGame.is_kids_contest && !inspectMode && !editingPoem && (
              submitOpen ? (
                <SubmitPoemForm
                  vkId={user.vk_id}
                  groupId={groupId}
                  format={activeFormat}
                  myCount={myPoems.length}
                  maxPerAuthor={maxPerAuthor}
                  allowDisableReviews={cleanGame.allow_disable_reviews}
                  defaultReviewsDisabled={state.default_reviews_disabled}
                  onSubmitted={() => {
                    setSubmitOpen(false);
                    notifySuccess(terms.submittedToast);
                    void refresh();
                  }}
                  onError={notifyError}
                  onCancelEdit={() => setSubmitOpen(false)}
                />
              ) : myPoems.length < maxPerAuthor ? (
                <button
                  type="button"
                  onClick={() => setSubmitOpen(true)}
                  className="btn-primary w-full justify-center py-3 text-sm"
                >
                  <Plus className="h-4 w-4" />
                  <span>{terms.submitButton}</span>
                </button>
              ) : null
            )}

            {livePhase === 'submission' && editingPoem && !inspectMode && (
              <SubmitPoemForm
                vkId={user.vk_id}
                groupId={groupId}
                format={activeFormat}
                myCount={myPoems.length}
                maxPerAuthor={maxPerAuthor}
                allowDisableReviews={cleanGame.allow_disable_reviews}
                defaultReviewsDisabled={state.default_reviews_disabled}
                editing={{
                  poemId: editingPoem.id,
                  title: editingPoem.title,
                  body: editingPoem.body,
                  reviewsDisabled: editingPoem.reviews_disabled,
                }}
                onSubmitted={() => {
                  setEditingPoem(null);
                  notifySuccess('Изменения сохранены');
                  void refresh();
                }}
                onError={notifyError}
                onCancelEdit={() => setEditingPoem(null)}
              />
            )}

            {livePhase === 'results' && (
              <WinnersBlock
                poems={poemsList}
                game={cleanGame}
                groupTitle={groupTitle}
                organizerName={resolvedOrganizerName}
                effectivePlan={effectivePlan}
                isAdmin={isAdmin}
                isSuperAdmin={isSuperAdmin}
                onOpenAuthor={setViewedAuthor}
                onUpgradePlan={() => setTab('manage')}
                onNotify={notifySuccess}
              />
            )}

            {livePhase === 'voting' && (
              <div className="font-ui flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />
                <span>Авторы пока скрыты. Голосуйте за понравившиеся работы и оставляйте анонимные рецензии.</span>
              </div>
            )}

            <section className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-ui text-sm font-semibold text-stone-700">
                  {livePhase === 'results' ? 'Все работы (по голосам)' : 'Работы участников'}
                </h2>
                <span className="font-ui text-xs text-stone-500">
                  {state.poems.length} {plural(state.poems.length, 'работа', 'работы', 'работ')}
                </span>
              </div>

              {orderedPoems.length === 0 ? (
                <EmptyState title={terms.emptyWorksTitle} description={terms.emptyWorksDescription} />
              ) : (
                orderedPoems.map((poem) => (
                  <PoemCard
                    key={poem.id}
                    poem={poem}
                    game={cleanGame}
                    groupId={groupId}
                    user={user}
                    reviewBannedByMe={reviewBannedByMe}
                    place={winnerPlaceByPoemId.get(poem.id)}
                    onChanged={() => void refresh()}
                    onError={notifyError}
                    onSuccess={notifySuccess}
                    onEdit={(p) => {
                      setEditingPoem(p);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenAuthor={setViewedAuthor}
                    readOnly={inspectMode}
                  />
                ))
              )}
            </section>
          </div>
        )}

        <footer className="pt-4 text-center">
          <p className="font-ui text-[11px] leading-relaxed text-stone-400">
            Разработчик и владелец платформы «Турнир талантов» не несёт ответственности за содержание работ и комментариев, размещаемых пользователями.
          </p>
        </footer>
         {(status === 'approved' || isSuperAdmin) && !showWelcomeSetup && !showConnectScreen && (
     <nav className="fixed bottom-3 left-1/2 z-30 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-around rounded-2xl border border-stone-200/80 bg-white/90 px-2 py-1.5 shadow-xl backdrop-blur-md dark:border-indigo-500/30 dark:bg-slate-900/90">
       <button
         type="button"
         onClick={() => {
           setTab('game');
           setViewedAuthor(null);
         }}
         className={`font-ui flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[10px] font-semibold transition ${
           tab === 'game' ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-500'
         }`}
       >
         <Trophy className="h-4 w-4" />
         <span>Турнир</span>
       </button>

       <button
         type="button"
         onClick={() => {
           setTab('archive');
           setViewedAuthor(null);
         }}
         className={`font-ui flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[10px] font-semibold transition ${
           tab === 'archive' ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-500'
         }`}
       >
         <Archive className="h-4 w-4" />
         <span>Архив</span>
       </button>

       {!inspectMode && (
         <button
           type="button"
           onClick={() => {
             setTab('collection');
             setViewedAuthor(null);
           }}
           className={`font-ui flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[10px] font-semibold transition ${
             tab === 'collection' ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-500'
           }`}
         >
           <BookMarked className="h-4 w-4" />
           <span>Сборник</span>
         </button>
       )}

       {isAdmin && (
         <button
           type="button"
           onClick={() => {
             setTab('manage');
             setViewedAuthor(null);
           }}
           className={`font-ui flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[10px] font-semibold transition ${
             tab === 'manage' ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-500'
           }`}
         >
           <Settings className="h-4 w-4" />
           <span>Пульт</span>
         </button>
       )}
     </nav>
   )}
      </main>
    </div>
  );
}

export default App;

