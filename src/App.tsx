import {
  Archive,
  BookMarked,
  Clock,
  Crown,
  ExternalLink,
  Feather,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AuthorCollection } from './components/AuthorCollection';
import { Countdown } from './components/Countdown';
import { EmptyState } from './components/EmptyState';
import { GamesArchive } from './components/GamesArchive';
import { PoemCard } from './components/PoemCard';
import { SubmitPoemForm } from './components/SubmitPoemForm';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { Toast, type ToastMessage } from './components/Toast';
import { WelcomeSetup } from './components/WelcomeSetup';
import { WinnersBlock } from './components/WinnersBlock';
import { ensureMembership, getAppState, registerOrLogin } from './lib/api';
import { computeWinners, formatMsk, PHASE_LABELS, phaseOfGame } from './lib/phase';
import { termsFor } from './lib/terms';
import { displayName, plural } from './lib/types';
import type { AppState, CurrentUser, PersonInfo, Poem } from './lib/types';
import { getVkLaunchContext } from './lib/vk';

const USER_STORAGE_KEY = 'poetry_contest_user_v1';
const LAST_GAME_KEY = 'poetry_contest_last_game_id';
const SUPER_ADMIN_VK_ID = '18912302';

type Tab = 'game' | 'archive' | 'collection' | 'manage' | 'platform';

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
        setGroupId(ctx.groupId);
        setIsGroupAdmin(ctx.isGroupAdmin);
        setIsVkLaunch(ctx.isVkLaunch);
        if (ctx.profile) {
          await registerOrLogin(ctx.profile);
          await ensureMembership(ctx.profile.vk_id, ctx.groupId, ctx.isGroupAdmin);
          if (cancelled) return;
          setUser(ctx.profile);
          saveUser(ctx.profile);
        } else if (loadSavedUser()) {
          const saved = loadSavedUser()!;
          await registerOrLogin(saved);
          await ensureMembership(saved.vk_id, ctx.groupId, ctx.isGroupAdmin);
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

  const prevPhaseRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || vkChecking || !state || state.me_status !== 'approved') return;
    if (editingPoem || submitOpen || tab === 'manage' || tab === 'collection' || tab === 'platform') return;
    const id = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 20000);
    return () => window.clearInterval(id);
  }, [user, vkChecking, state, refresh, editingPoem, submitOpen, tab]);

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
    if (!state) return [];
    if (livePhase !== 'results') return state.poems;
    return [...state.poems].sort((a, b) => b.likes_count - a.likes_count || a.number - b.number);
  }, [state, livePhase]);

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
                placeholder="Например: 123456789 или https://vk.com"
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
