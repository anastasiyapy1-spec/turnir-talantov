import { CalendarDays, Clock, ExternalLink, History, Layers, Loader2, LogIn, RefreshCw, Trophy, Wrench, BookOpen } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminPanel } from '@/components/AdminPanel';
import { AuthorCollection } from '@/components/AuthorCollection';
import { Countdown } from '@/components/Countdown';
import { EmptyState } from '@/components/EmptyState';
import { GamesArchive } from '@/components/GamesArchive';
import { PoemCard } from '@/components/PoemCard';
import { SubmitPoemForm } from '@/components/SubmitPoemForm';
import { Toast } from '@/components/Toast';
import { WelcomeSetup } from '@/components/WelcomeSetup';
import { WinnersBlock } from '@/components/WinnersBlock';
import { ensureMembership, getAppState, getCommunitySettings, registerOrLogin } from '@/lib/api';
import { PHASE_LABELS, formatMsk, placeByPoemId } from '@/lib/phase';
import { termsFor } from '@/lib/terms';
import { getVkLaunchContext, readLaunchParams } from '@/lib/vk';
import type { AppState, PersonInfo, Poem } from '@/lib/types';

type LoginMode = 'checking_vk' | 'vk_failed' | 'logging_in';
type Tab = 'game' | 'archive' | 'collection' | 'manage';

const TEST_GROUP_KEY = 'tt_test_group_id';

function App() {
  const [user, setUser] = useState<{ vk_id: string; first_name: string; last_name: string; photo_url: string | null; isGroupAdmin: boolean } | null>(null);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [state, setState] = useState<AppState | null>(null);
  const [loginMode, setLoginMode] = useState<LoginMode>('checking_vk');
  const [loggingIn, setLoggingIn] = useState(false);
  const [testId, setTestId] = useState('');
  const [toast, setToast] = useState<{ kind: 'error' | 'success'; message: string } | null>(null);
  const [tab, setTab] = useState<Tab>('game');
  const [refreshing, setRefreshing] = useState(false);
  const [editingPoem, setEditingPoem] = useState<Poem | null>(null);
  const [viewedAuthor, setViewedAuthor] = useState<PersonInfo | null>(null);

  const isTestGroup = groupId === 0;

  const openAuthor = (author: PersonInfo) => {
    setViewedAuthor(author);
    setTab('collection');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showToast = (kind: 'error' | 'success', message: string) => {
    setToast({ kind, message });
    if (kind === 'success') setTimeout(() => setToast(null), 3500);
  };
  const showError = (message: string) => showToast('error', message);

  const loadState = useCallback(async (vkId: string, gid: number) => {
    const s = await getAppState(vkId, gid);
    setState(s);
    return s;
  }, []);

  const emptyState = (): AppState => ({
    community: null,
    community_exists: false,
    game: null,
    phase: 'no_game',
    me_status: null,
    is_admin: false,
    default_reviews_disabled: false,
    users_summary: null,
    poems: [],
  });

  const withTimeout = async <T,>(p: Promise<T>, ms: number): Promise<T> => {
    return await Promise.race([
      p,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('Не удалось загрузить данные — проверьте соединение')), ms)),
    ]);
  };

  const bootstrap = useCallback(async (vkId: string, gid: number, isGroupAdmin: boolean, names: { first_name: string; last_name: string; photo_url: string | null }) => {
    await registerOrLogin({ vk_id: vkId, ...names });
    await ensureMembership(vkId, gid, isGroupAdmin);
    return loadState(vkId, gid);
  }, [loadState]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ctx = await getVkLaunchContext();
      if (cancelled) return;
      const savedTestGroup = Number(localStorage.getItem(TEST_GROUP_KEY) ?? '0');
      const gid = ctx.groupId !== 0 ? ctx.groupId : (Number.isFinite(savedTestGroup) ? savedTestGroup : 0);
      if (ctx.profile) {
        try {
          const s = await withTimeout(
            bootstrap(ctx.profile.vk_id, gid, ctx.isGroupAdmin, {
              first_name: ctx.profile.first_name,
              last_name: ctx.profile.last_name,
              photo_url: ctx.profile.photo_url,
            }),
            10000
          );
          if (cancelled) return;
          setUser({ ...ctx.profile, isGroupAdmin: ctx.isGroupAdmin });
          setGroupId(gid);
          setState(s);
        } catch (err) {
          if (cancelled) return;
          // Never hang on the loading screen: show the app with an error toast
          // so the user can retry via the refresh button.
          setUser({ ...ctx.profile, isGroupAdmin: ctx.isGroupAdmin });
          setGroupId(gid);
          setState(emptyState());
          showError(err instanceof Error ? err.message : 'Ошибка входа — нажмите «Обновить», чтобы повторить');
        }
      }
      if (!cancelled && !ctx.profile && !ctx.isVkLaunch) setLoginMode('vk_failed');
    })();
    return () => {
      cancelled = true;
    };
  }, [bootstrap]);

  const refresh = useCallback(async () => {
    if (!user || groupId === null) return;
    setRefreshing(true);
    try {
      if (state === null) {
        await registerOrLogin(user);
        await ensureMembership(user.vk_id, groupId, user.isGroupAdmin);
      }
      await loadState(user.vk_id, groupId);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Ошибка загрузки');
    } finally {
      setRefreshing(false);
    }
  }, [user, groupId, state, loadState]);

  useEffect(() => {
    if (!user || groupId === null) return;
    const id = setInterval(() => {
      refresh();
    }, 20000);
    return () => clearInterval(id);
  }, [user, groupId, refresh]);

  const handleTestLogin = async () => {
    if (loggingIn || !testId.trim()) return;
    setLoggingIn(true);
    try {
      const gid = groupId ?? Number(localStorage.getItem(TEST_GROUP_KEY) ?? '0');
      const vkId = testId.trim();
      await registerOrLogin({ vk_id: vkId, first_name: 'Тест', last_name: vkId, photo_url: null });
      await ensureMembership(vkId, gid, true);
      const s = await loadState(vkId, gid);
      setUser({ vk_id: vkId, first_name: 'Тест', last_name: vkId, photo_url: null, isGroupAdmin: true });
      setGroupId(gid);
      setState(s);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Ошибка входа');
    } finally {
      setLoggingIn(false);
    }
  };

  const changeTestGroup = (raw: string) => {
    const gid = Number(raw.replace(/\D/g, '')) || 0;
    localStorage.setItem(TEST_GROUP_KEY, String(gid));
    window.location.reload();
  };

  const phase = state?.phase ?? 'no_game';
  const game = state?.game ?? null;
  const poems = state?.poems ?? [];
  const community = state?.community ?? null;
  const meStatus = state?.me_status ?? null;
  const needsSetup = Boolean(state && state.community_exists && !community?.initialized && state.is_admin);
  const format = game?.format ?? community?.format ?? 'poetry';
  const terms = termsFor(format);
  const myCount = useMemo(() => poems.filter((p) => p.is_mine).length, [poems]);
  const reviewBannedByMe = useMemo(() => poems.some((p) => p.is_mine && p.reviews_disabled), [poems]);
  const placeMap = useMemo(
    () => (phase === 'results' ? placeByPoemId(poems) : new Map<string, number>()),
    [poems, phase]
  );
  const admin = state?.is_admin ?? false;
  const pendingCount = state?.users_summary?.pending ?? 0;
  const appHref = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';

  const startEdit = (poem: Poem) => {
    setEditingPoem(poem);
    setTab('game');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderTestLogin = (isVkLaunch: boolean) => (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-800">
            <Trophy className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-2xl font-semibold text-stone-900">Турнир талантов</h1>
          <p className="mt-1 text-sm text-stone-500">Анонимные творческие конкурсы</p>
        </div>
        {isVkLaunch ? (
          <div className="mb-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-center text-xs text-amber-800">
            Не удалось загрузить профиль ВКонтакте — нажмите «Войти», чтобы повторить попытку
          </div>
        ) : (
          <div className="mb-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-center text-xs text-amber-800">
            ВКонтакте недоступен — открыт тестовый вход
          </div>
        )}
        {!isVkLaunch && (
          <>
            <label className="font-ui mb-1.5 block text-sm font-medium text-stone-700" htmlFor="test-id">
              Тестовый вход
            </label>
            <input
              id="test-id"
              value={testId}
              onChange={(e) => setTestId(e.target.value)}
              placeholder="Введите ID пользователя"
              className="input"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleTestLogin();
              }}
            />
            <button
              onClick={handleTestLogin}
              disabled={!testId.trim() || loggingIn}
              className="btn-primary mt-3 w-full"
            >
              {loggingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              Войти
            </button>
            <p className="mt-3 text-center text-xs text-stone-400">
              Тестовый вход получает права администратора сообщества
            </p>
          </>
        )}
      </div>
    </div>
  );

  const renderLoginScreen = () => {
    const launch = readLaunchParams();
    const isVkLaunch = launch.vk_user_id !== undefined || launch.vk_app_id !== undefined || launch.sign !== undefined;
    return isVkLaunch ? (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-stone-50">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-800">
          <Trophy className="h-7 w-7 text-white" />
        </div>
        <p className="font-ui text-sm text-stone-500">Вход через ВКонтакте…</p>
        <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
      </div>
    ) : (
      renderTestLogin(false)
    );
  };

  if (!user) {
    return renderLoginScreen();
  }

  if (groupId === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
      </div>
    );
  }

  if (meStatus === 'pending') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
        <div className="card w-full max-w-sm p-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100">
            <Clock className="h-7 w-7 text-amber-700" />
          </div>
          <h1 className="text-xl font-semibold text-stone-900">Заявка отправлена</h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Ваша заявка на участие отправлена администраторам. Доступ откроется после проверки.
          </p>
          <button onClick={refresh} disabled={refreshing} className="btn-secondary mt-5 w-full">
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Проверить статус
          </button>
        </div>
      </div>
    );
  }

  if (meStatus === 'rejected') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
        <div className="card w-full max-w-sm p-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100">
            <XCircleIcon />
          </div>
          <h1 className="text-xl font-semibold text-stone-900">Доступ закрыт</h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Ваша заявка была отклонена администратором. Если вы считаете это ошибкой — свяжитесь с организаторами.
          </p>
        </div>
      </div>
    );
  }

  const headerChatHref = community?.chat_url?.trim() || '';

  return (
    <div className="min-h-screen bg-stone-50 pb-12">
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800">
              <Trophy className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight text-stone-900">Турнир талантов</h1>
              <p className="font-ui text-xs text-stone-500">
                {game ? `Выпуск №${game.number} · ${PHASE_LABELS[phase]}` : 'Конкурс ещё не начался'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {headerChatHref && (
              <a
                href={headerChatHref}
                target="_blank"
                rel="noreferrer"
                className="font-ui inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs font-medium text-stone-600 transition hover:border-emerald-300 hover:text-emerald-800"
                aria-label="Сообщество конкурса"
                title="Сообщество конкурса"
              >
                <ExternalLink className="h-4 w-4" />
                <span className="hidden sm:inline">Сообщество</span>
              </a>
            )}
            <button
              onClick={refresh}
              disabled={refreshing}
              className="rounded-xl border border-stone-300 bg-white p-2 text-stone-600 transition hover:bg-stone-100 disabled:opacity-50"
              aria-label="Обновить данные"
              title="Обновить"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <div className="flex items-center gap-2.5">
              <a
                href={`https://vk.com/id${user.vk_id}`}
                target="_blank"
                rel="noreferrer"
                className="shrink-0"
              >
                {user.photo_url ? (
                  <img src={user.photo_url} alt="" className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-800 font-ui text-sm font-semibold text-white">
                    {(user.first_name || user.vk_id).charAt(0).toUpperCase()}
                  </div>
                )}
              </a>
              <div className="text-right">
                <a
                  href={`https://vk.com/id${user.vk_id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-ui block text-sm font-medium text-stone-900 underline-offset-2 hover:underline"
                >
                  {[user.first_name, user.last_name].filter(Boolean).join(' ') || `id${user.vk_id}`}
                </a>
                <p className={`font-ui text-xs ${admin ? 'font-medium text-amber-700' : 'text-stone-500'}`}>
                  {admin ? 'Админ' : 'Участник'}
                  {isTestGroup && ' · тест'}
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="mx-auto flex max-w-2xl gap-1 px-4 pb-2">
          <button
            onClick={() => setTab('game')}
            className={`font-ui flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:flex-none sm:px-3 ${
              tab === 'game' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Текущий конкурс
          </button>
          <button
            onClick={() => setTab('archive')}
            className={`font-ui flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:flex-none sm:px-3 ${
              tab === 'archive' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Архив
          </button>
          <button
            onClick={() => setTab('collection')}
            className={`font-ui flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:flex-none sm:px-3 ${
              tab === 'collection' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {terms.collectionTab}
          </button>
          {admin && (
            <button
              onClick={() => setTab('manage')}
              className={`font-ui flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:flex-none sm:px-3 ${
                tab === 'manage' ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              Управление
              {pendingCount > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-amber-900">{pendingCount}</span>}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        {isTestGroup && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-sky-50 px-4 py-3 text-xs text-sky-900">
            <span className="font-medium">Тестовый режим:</span>
            <span>группа</span>
            <input
              defaultValue={String(groupId)}
              onBlur={(e) => {
                if (Number(e.target.value.replace(/\D/g, '')) !== groupId) changeTestGroup(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') changeTestGroup((e.target as HTMLInputElement).value);
              }}
              inputMode="numeric"
              className="w-24 rounded-lg border border-sky-200 px-2 py-1 text-xs"
              aria-label="Тестовый ID группы"
            />
            <span className="text-sky-700">— укажите ID сообщества ВК, чтобы посмотреть его конкурсы.</span>
          </div>
        )}

        {tab === 'archive' && <GamesArchive user={user} groupId={groupId} isAdmin={admin} onOpenAuthor={openAuthor} onError={showError} />}

        {tab === 'collection' && (
          <AuthorCollection
            viewerVkId={user.vk_id}
            groupId={groupId}
            format={format}
            author={viewedAuthor ?? user}
            currentGame={game ? { number: game.number, theme: game.theme } : null}
            currentPoems={viewedAuthor ? (viewedAuthor.vk_id === user.vk_id ? poems : []) : poems}
            isSelf={!viewedAuthor || viewedAuthor.vk_id === user.vk_id}
            onBack={() => setViewedAuthor(null)}
            onError={showError}
            onSuccess={(m) => showToast('success', m)}
          />
        )}

        {tab === 'manage' && admin && (
          <AdminPanel
            vkId={user.vk_id}
            groupId={groupId}
            isTestGroup={isTestGroup}
            appHref={appHref}
            community={community}
            game={game ? { number: game.number, theme: game.theme, submission_deadline: game.submission_deadline, format: game.format } : null}
            phase={phase}
            poems={poems}
            nextGameNumber={game ? game.number + 1 : 1}
            pendingCount={pendingCount}
            onChanged={refresh}
            onError={showError}
            onSuccess={(m) => showToast('success', m)}
          />
        )}

        {tab === 'game' && (
          <>
            {needsSetup && <WelcomeSetup user={user} groupId={groupId} community={community} onSaved={refresh} onError={showError} onSuccess={(m) => showToast('success', m)} />}

            {game && (
              <section className="card p-5">
                <p className="font-ui mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-emerald-800">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Тема выпуска №{game.number}
                </p>
                <h2 className="text-xl font-semibold leading-tight text-stone-900">{game.theme}</h2>
                <div className="font-ui mt-3 space-y-1.5 text-sm text-stone-600">
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-stone-400" />
                    {terms.deadlineLabel} до: {formatMsk(game.submission_deadline)} МСК
                    {phase === 'submission' && (
                      <span className="ml-1 font-medium text-emerald-800">
                        · осталось <Countdown targetIso={game.submission_deadline} onExpire={refresh} />
                      </span>
                    )}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-stone-400" />
                    Голосование до: {formatMsk(game.voting_deadline)} МСК
                    {phase === 'voting' && (
                      <span className="ml-1 font-medium text-emerald-800">
                        · осталось <Countdown targetIso={game.voting_deadline} onExpire={refresh} />
                      </span>
                    )}
                  </p>
                </div>
              </section>
            )}

            {phase === 'no_game' && !needsSetup && <EmptyState text="Администратор ещё не создал выпуск. Загляните позже!" />}

            {phase === 'submission' && (
              <SubmitPoemForm
                key={editingPoem ? editingPoem.id : 'new'}
                vkId={user.vk_id}
                groupId={groupId}
                format={format}
                myCount={myCount}
                allowDisableReviews={game?.allow_disable_reviews ?? false}
                defaultReviewsDisabled={state?.default_reviews_disabled ?? false}
                onSubmitted={() => {
                  setEditingPoem(null);
                  refresh();
                }}
                onError={showError}
                editing={
                  editingPoem
                    ? {
                        poemId: editingPoem.id,
                        title: editingPoem.title,
                        body: editingPoem.body,
                        reviewsDisabled: editingPoem.reviews_disabled,
                      }
                    : null
                }
                onCancelEdit={() => setEditingPoem(null)}
              />
            )}

            {phase === 'results' && <WinnersBlock poems={poems} onOpenAuthor={openAuthor} />}

            {phase !== 'no_game' && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-ui text-sm font-semibold uppercase tracking-wide text-stone-500">
                    {phase === 'submission' && terms.feedLabel}
                    {phase === 'voting' && 'Голосование'}
                    {phase === 'results' && terms.resultsItemsLabel}
                  </h2>
                  <button
                    onClick={refresh}
                    disabled={refreshing}
                    className="font-ui inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    Обновить ленту
                  </button>
                </div>
                {poems.length === 0 ? (
                  <EmptyState text={phase === 'submission' ? terms.emptyFeed : 'Работ пока нет.'} />
                ) : (
                  poems.map((poem) => (
                    <PoemCard
                      key={poem.id}
                      poem={poem}
                      game={game!}
                      groupId={groupId}
                      user={user}
                      reviewBannedByMe={reviewBannedByMe}
                      place={placeMap.get(poem.id)}
                      onChanged={refresh}
                      onError={showError}
                      onSuccess={(m) => showToast('success', m)}
                      onEdit={startEdit}
                      onOpenAuthor={phase === 'results' ? openAuthor : undefined}
                    />
                  ))
                )}
              </section>
            )}
          </>
        )}
      </main>

      {toast && <Toast kind={toast.kind} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

function XCircleIcon() {
  return (
    <svg className="h-7 w-7 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="10" />
      <path d="M15 9l-6 6M9 9l6 6" strokeLinecap="round" />
    </svg>
  );
}

export default App;
