import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Award,
  BookOpen,
  Crown,
  Feather,
  Info,
  LogIn,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { ArchiveView } from './components/ArchiveView';
import { CollectionView } from './components/CollectionView';
import { CommunitySetup } from './components/CommunitySetup';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameBoard } from './components/GameBoard';
import { LegalModal } from './components/LegalModal';
import { PendingScreen } from './components/PendingScreen';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { Toast, type ToastMessage } from './components/Toast';
import { ensureMembership, getAppState, registerOrLogin } from './lib/api';
import { formatApiError } from './lib/errors';
import type { AppState, CurrentUser } from './types';
import { getVkLaunchContext } from './lib/vk';

type Tab = 'game' | 'archive' | 'collection' | 'admin' | 'platform';

const STORAGE_KEY = 'tvorcheskie_budni_user_v2';
const GROUP_STORAGE_KEY = 'tvorcheskie_budni_group_v2';

function loadSavedUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CurrentUser;
    return parsed?.vk_id ? parsed : null;
  } catch {
    return null;
  }
}

function loadSavedGroupId(): number {
  try {
    const raw = localStorage.getItem(GROUP_STORAGE_KEY);
    if (!raw) return 0;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function AppContent() {
  const [user, setUser] = useState<CurrentUser | null>(() => loadSavedUser());
  const [groupId, setGroupId] = useState<number>(() => loadSavedGroupId());
  const [isGroupAdmin, setIsGroupAdmin] = useState(false);
  const [isVkLaunch, setIsVkLaunch] = useState(false);
  const [booting, setBooting] = useState(true);

  const [state, setState] = useState<AppState | null>(null);
  const [loadingState, setLoadingState] = useState(false);
  const [tab, setTab] = useState<Tab>('game');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | 'offer' | null>(null);

  const [manualId, setManualId] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualGroupId, setManualGroupId] = useState('');
  const [manualAdmin, setManualAdmin] = useState(true);
  const [manualLoading, setManualLoading] = useState(false);

  const notifyError = useCallback((err: unknown, fallback = 'Что-то пошло не так') => {
    setToast({ kind: 'error', text: formatApiError(err, fallback) });
  }, []);

  const notifySuccess = useCallback((text: string) => {
    setToast({ kind: 'success', text });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ctx = await getVkLaunchContext();
      if (cancelled) return;

      setIsVkLaunch(ctx.isVkLaunch);
      let activeGroupId = ctx.groupId;
      if (activeGroupId > 0) {
        setGroupId(activeGroupId);
        try {
          localStorage.setItem(GROUP_STORAGE_KEY, String(activeGroupId));
        } catch {
          /* ignore */
        }
      } else {
        activeGroupId = loadSavedGroupId();
      }
      setIsGroupAdmin(ctx.isGroupAdmin);

      if (ctx.profile) {
        const nextUser: CurrentUser = {
          vk_id: ctx.profile.vk_id,
          first_name: ctx.profile.first_name || 'Участник',
          last_name: ctx.profile.last_name || '',
          photo_url: ctx.profile.photo_url,
        };
        setUser(nextUser);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
        } catch {
          /* ignore */
        }
        try {
          await registerOrLogin(nextUser);
          if (activeGroupId > 0) {
            await ensureMembership(nextUser.vk_id, activeGroupId, ctx.isGroupAdmin);
          }
        } catch (err) {
          if (!cancelled) notifyError(err, 'Не удалось выполнить вход');
        }
      }

      if (!cancelled) setBooting(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [notifyError]);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoadingState(true);
    try {
      const next = await getAppState(user.vk_id, groupId);
      setState(next);
    } catch (err) {
      notifyError(err, 'Не удалось загрузить данные конкурса');
    } finally {
      setLoadingState(false);
    }
  }, [user, groupId, notifyError]);

  useEffect(() => {
    if (!booting && user) {
      void refresh();
    }
  }, [booting, user, refresh]);

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualId.trim().replace(/\D/g, '');
    if (!cleaned) {
      setToast({ kind: 'error', text: 'Укажите числовой VK ID' });
      return;
    }
    const parts = manualName.trim().split(/\s+/).filter(Boolean);
    const nextUser: CurrentUser = {
      vk_id: cleaned,
      first_name: parts[0] ?? 'Участник',
      last_name: parts.slice(1).join(' '),
      photo_url: null,
    };
    const parsedGroup = Number(manualGroupId.trim().replace(/\D/g, '')) || 0;

    setManualLoading(true);
    try {
      await registerOrLogin(nextUser);
      if (parsedGroup > 0) {
        await ensureMembership(nextUser.vk_id, parsedGroup, manualAdmin);
      }
      setUser(nextUser);
      setGroupId(parsedGroup);
      setIsGroupAdmin(parsedGroup > 0 ? manualAdmin : false);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
        localStorage.setItem(GROUP_STORAGE_KEY, String(parsedGroup));
      } catch {
        /* ignore */
      }
    } catch (err) {
      notifyError(err, 'Не удалось выполнить вход');
    } finally {
      setManualLoading(false);
    }
  };
  const handleLogout = () => {
    setUser(null);
    setState(null);
    setTab('game');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-parchment px-4">
        <div className="text-center">
          <Feather className="mx-auto h-8 w-8 animate-pulse text-bordeaux" />
          <p className="font-ui mt-3 text-sm text-ink-soft">Открываем творческий клуб…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col justify-between bg-parchment px-4 py-10">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-3xl border border-hairline bg-card p-6 shadow-sm sm:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-bordeaux/10 text-bordeaux">
                <Feather className="h-5 w-5" />
              </div>
              <div>
                <p className="font-ui text-[11px] font-medium uppercase tracking-widest text-ink-soft">
                  Поэтический клуб · ВКонтакте
                </p>
                <h1 className="font-serif text-xl font-bold text-ink">Турнир талантов</h1>
              </div>
            </div>

            <p className="font-ui mt-4 text-xs leading-relaxed text-ink-soft">
              Внутри ВКонтакте профиль определяется автоматически. Для прямого входа укажите ваш числовой{' '}
              <span className="font-medium text-ink">VK ID</span>:
            </p>

            <form onSubmit={handleManualLogin} className="mt-5 space-y-3.5">
              <div>
                <label className="font-ui block text-xs font-medium text-ink">Ваш VK ID *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={manualId}
                  onChange={(e) => setManualId(e.target.value)}
                  placeholder="Например: 18912302"
                  className="font-ui mt-1 w-full rounded-xl border border-hairline bg-parchment/60 px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-bordeaux"
                />
              </div>

              <div>
                <label className="font-ui block text-xs font-medium text-ink">
                  Имя и фамилия <span className="font-normal text-ink-soft">(необязательно)</span>
                </label>
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Анна Ахматова"
                  className="font-ui mt-1 w-full rounded-xl border border-hairline bg-parchment/60 px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-bordeaux"
                />
              </div>

              <div>
                <label className="font-ui block text-xs font-medium text-ink">
                  ID сообщества ВК <span className="font-normal text-ink-soft">(необязательно)</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={manualGroupId}
                  onChange={(e) => setManualGroupId(e.target.value)}
                  placeholder="Например: 230000001"
                  className="font-ui mt-1 w-full rounded-xl border border-hairline bg-parchment/60 px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-bordeaux"
                />
              </div>

              {manualGroupId.trim() !== '' && (
                <label className="font-ui flex cursor-pointer items-center gap-2 text-xs text-ink-soft">
                  <input
                    type="checkbox"
                    checked={manualAdmin}
                    onChange={(e) => setManualAdmin(e.target.checked)}
                    className="h-4 w-4 rounded border-hairline accent-bordeaux"
                  />
                  Войти как администратор этого сообщества
                </label>
              )}

              <button
                type="submit"
                disabled={manualLoading}
                className="font-ui mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-bordeaux px-4 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-bordeaux/90 disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                {manualLoading ? 'Входим…' : 'Войти'}
              </button>
            </form>
          </div>
        </div>

        <footer className="font-ui mx-auto mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-ink-soft">
          <button onClick={() => setLegalDoc('terms')} className="hover:text-bordeaux hover:underline">
            Правила клуба
          </button>
          <span>·</span>
          <button onClick={() => setLegalDoc('privacy')} className="hover:text-bordeaux hover:underline">
            Конфиденциальность
          </button>
          <span>·</span>
          <button onClick={() => setLegalDoc('offer')} className="hover:text-bordeaux hover:underline">
            Оферта
          </button>
        </footer>

        {legalDoc && <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />}
        <Toast message={toast} onClose={() => setToast(null)} />
      </div>
    );
  }

  const isSuperAdmin = Boolean(state?.is_super_admin);
  const isAdmin = Boolean(state?.is_admin || isGroupAdmin || isSuperAdmin);
  const isApproved = state?.me_status === 'approved' || isAdmin;
  const effectiveGroupId = state?.group_id ?? groupId;

  return (
    <div className="min-h-screen bg-parchment pb-16">
      <header className="sticky top-0 z-30 border-b border-hairline bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-bordeaux/10 text-bordeaux">
              <Feather className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-serif truncate text-base font-bold text-ink">
                {state?.community?.title || 'Турнир талантов'}
              </h1>
              <p className="font-ui truncate text-[11px] text-ink-soft">
                {user.first_name} {user.last_name} · ID {user.vk_id}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {state?.effective_plan && state.effective_plan !== 'free_trial' && (
              <span className="font-ui hidden items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-medium text-amber-900 sm:inline-flex">
                <Crown className="h-3 w-3" />
                {state.effective_plan === 'premium' ? 'Премиум' : 'Клуб'}
              </span>
            )}
            {!isVkLaunch && (
              <button
                onClick={handleLogout}
                className="font-ui rounded-xl border border-hairline px-2.5 py-1.5 text-xs text-ink-soft transition hover:border-bordeaux/40 hover:text-ink"
              >
                Выйти
              </button>
            )}
          </div>
        </div>

        <nav className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-4 pb-2.5">
          <button
            onClick={() => setTab('game')}
            className={`font-ui flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              tab === 'game' ? 'bg-bordeaux text-white' : 'text-ink-soft hover:bg-parchment hover:text-ink'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Выпуск
          </button>

          <button
            onClick={() => setTab('archive')}
            className={`font-ui flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              tab === 'archive' ? 'bg-bordeaux text-white' : 'text-ink-soft hover:bg-parchment hover:text-ink'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Архив
          </button>

          <button
            onClick={() => setTab('collection')}
            className={`font-ui flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              tab === 'collection' ? 'bg-bordeaux text-white' : 'text-ink-soft hover:bg-parchment hover:text-ink'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Мой сборник
          </button>

          {isAdmin && (
            <button
              onClick={() => setTab('admin')}
              className={`font-ui flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                tab === 'admin' ? 'bg-bordeaux text-white' : 'text-ink-soft hover:bg-parchment hover:text-ink'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Управление
            </button>
          )}

          {isSuperAdmin && (
            <button
              onClick={() => setTab('platform')}
              className={`font-ui flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                tab === 'platform'
                  ? 'bg-amber-700 text-white'
                  : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Платформа
            </button>
          )}
        </nav>
      </header>

           <main className="mx-auto max-w-3xl px-4 pt-5">
        {loadingState && !state ? (
          <div className="rounded-3xl border border-hairline bg-card p-8 text-center">
            <Feather className="mx-auto h-6 w-6 animate-pulse text-bordeaux" />
            <p className="font-ui mt-2 text-xs text-ink-soft">Загружаем материалы конкурса…</p>
          </div>
        ) : tab === 'platform' && isSuperAdmin ? (
          <SuperAdminPanel vkId={user.vk_id} onError={notifyError} onSuccess={notifySuccess} />
        ) : effectiveGroupId === 0 && !isSuperAdmin ? (
          <div className="rounded-3xl border border-hairline bg-card p-6 text-center sm:p-8">
            <Award className="mx-auto h-8 w-8 text-bordeaux" />
            <h2 className="font-serif mt-3 text-lg font-bold text-ink">Откройте приложение из сообщества</h2>
            <p className="font-ui mx-auto mt-2 max-w-md text-xs leading-relaxed text-ink-soft">
              Чтобы участвовать в конкурсе или настроить его для своей группы, запустите «Турнир талантов» через кнопку в
              меню вашего поэтического сообщества ВКонтакте.
            </p>
          </div>
        ) : state && !state.initialized && effectiveGroupId > 0 ? (
          <CommunitySetup
            vkId={user.vk_id}
            groupId={effectiveGroupId}
            isAdmin={isAdmin}
            onDone={refresh}
            onError={notifyError}
            onSuccess={notifySuccess}
          />
        ) : state && !isApproved ? (
          <PendingScreen
            status={state.me_status ?? 'pending'}
            communityTitle={state.community?.title ?? 'Сообщество'}
            chatUrl={state.community?.chat_url ?? null}
            onRefresh={refresh}
          />
        ) : tab === 'archive' ? (
          <ArchiveView
            vkId={user.vk_id}
            groupId={effectiveGroupId}
            onError={notifyError}
            onSuccess={notifySuccess}
          />
        ) : tab === 'collection' ? (
          <CollectionView
            vkId={user.vk_id}
            groupId={effectiveGroupId}
            authorVkId={user.vk_id}
            authorName={`${user.first_name} ${user.last_name}`.trim() || 'Автор'}
            onError={notifyError}
          />
        ) : tab === 'admin' && isAdmin ? (
          <AdminPanel
            vkId={user.vk_id}
            groupId={effectiveGroupId}
            state={state}
            onRefresh={refresh}
            onError={notifyError}
            onSuccess={notifySuccess}
          />
        ) : state ? (
          <GameBoard
            vkId={user.vk_id}
            groupId={effectiveGroupId}
            state={state}
            isAdmin={isAdmin}
            onRefresh={refresh}
            onError={notifyError}
            onSuccess={notifySuccess}
          />
        ) : null}
      </main>

      <footer className="font-ui mx-auto mt-10 flex max-w-3xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 text-[11px] text-ink-soft">
        <button onClick={() => setLegalDoc('terms')} className="inline-flex items-center gap-1 hover:text-bordeaux hover:underline">
          <Info className="h-3 w-3" />
          Правила клуба
        </button>
        <span>·</span>
        <button onClick={() => setLegalDoc('privacy')} className="hover:text-bordeaux hover:underline">
          Конфиденциальность
        </button>
        <span>·</span>
        <button onClick={() => setLegalDoc('offer')} className="hover:text-bordeaux hover:underline">
          Оферта
        </button>
      </footer>

      {legalDoc && <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />}
      <Toast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

export default App;
