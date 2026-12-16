import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Feather,
  FlaskConical,
  HelpCircle,
  ListFilter,
  Loader2,
  LogIn,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { leaveCommunity, listMyCommunities, listPublicCommunities, type CommunityCatalogItem } from '../lib/api';
import { formatMsk, phaseOfGame } from '../lib/phase';
import { termsFor } from '../lib/terms';
import { parseGameTheme } from '../lib/themeImage';
import { addAppToCommunity, fetchGroupsInfoByIds, fetchMyAdminGroups, type VkAdminGroup } from '../lib/vk';

const SAVED_GROUPS_KEY = 'turnir_connected_groups_v1';
const SAVED_NAMES_KEY = 'turnir_connected_names_v1';
const APP_ID_SELF = 54945253;
const CREATE_GROUP_URL = ['https://vk.com', 'groups?w=groups_create'].join('/');
const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

export function loadSavedGroups(): number[] {
  try {
    const raw = localStorage.getItem(SAVED_GROUPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is number => typeof id === 'number' && id > 0 && id !== APP_ID_SELF)
      : [];
  } catch {
    return [];
  }
}

function loadSavedNames(): Record<number, string> {
  try {
    const raw = localStorage.getItem(SAVED_NAMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function rememberConnectedGroup(groupId: number, name?: string) {
  if (groupId <= 0 || groupId === APP_ID_SELF) return;
  try {
    const current = loadSavedGroups();
    if (!current.includes(groupId)) {
      localStorage.setItem(SAVED_GROUPS_KEY, JSON.stringify([groupId, ...current]));
    }
    if (name && name.trim()) {
      const names = loadSavedNames();
      names[groupId] = name.trim();
      localStorage.setItem(SAVED_NAMES_KEY, JSON.stringify(names));
    }
  } catch {
    /* ignore */
  }
}

function parseGroupIdInput(raw: string): number {
  const s = raw.trim();
  if (!s) return 0;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n === APP_ID_SELF ? 0 : n;
  }
  const hashMatch = s.match(/(?:group|club|vk_group_id)[=_-]?(\d+)/i);
  if (hashMatch) {
    const n = Number(hashMatch[1]);
    return n === APP_ID_SELF ? 0 : n;
  }
  const clubMatch = s.match(/vk\.(?:com|ru)\/(?:club|public)(\d+)/i);
  if (clubMatch) {
    const n = Number(clubMatch[1]);
    return n === APP_ID_SELF ? 0 : n;
  }
  return 0;
}

function describeGameStatus(lastGame: CommunityCatalogItem['last_game']): { label: string; tone: 'green' | 'amber' | 'stone' } {
  if (!lastGame) {
    return { label: 'Ожидает старта выпуска', tone: 'stone' };
  }
  const phase = phaseOfGame(
    {
      id: '',
      number: lastGame.number,
      theme: lastGame.theme,
      format: 'poetry',
      submission_deadline: lastGame.submission_deadline,
      voting_deadline: lastGame.voting_deadline,
      allow_disable_reviews: false,
      max_poems_per_author: 3,
    },
    Date.now()
  );
  if (phase === 'submission') {
    return { label: `Приём работ до ${formatMsk(lastGame.submission_deadline)}`, tone: 'green' };
  }
  if (phase === 'voting') {
    return { label: `Голосование до ${formatMsk(lastGame.voting_deadline)}`, tone: 'amber' };
  }
  return { label: `Итоги подведены ${formatMsk(lastGame.voting_deadline)}`, tone: 'stone' };
}
interface Props {
  vkId: string;
  isSuperAdmin: boolean;
  onConnected: (newGroupId: number) => Promise<void>;
  onOpenExisting: (existingGroupId: number, asAdmin: boolean) => Promise<void>;
  onOpenTestStand: () => void;
  onOpenPlatform: () => void;
  onError: (message: string) => void;
}

export function ConnectCommunity({
  vkId,
  isSuperAdmin,
  onConnected,
  onOpenExisting,
  onOpenTestStand,
  onOpenPlatform,
  onError,
}: Props) {
  const [connecting, setConnecting] = useState(false);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [leavingId, setLeavingId] = useState<number | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [myItems, setMyItems] = useState<CommunityCatalogItem[]>([]);
  const [publicItems, setPublicItems] = useState<CommunityCatalogItem[]>([]);
  const [groupMeta, setGroupMeta] = useState<Record<number, VkAdminGroup>>({});
  const [savedNames, setSavedNames] = useState<Record<number, string>>(() => loadSavedNames());

  const [loadingMyGroups, setLoadingMyGroups] = useState(false);
  const [vkAdminGroups, setVkAdminGroups] = useState<VkAdminGroup[] | null>(null);
  const [joinRef, setJoinRef] = useState('');
  const [openRole, setOpenRole] = useState<'participant' | 'organizer' | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  const participantRef = useRef<HTMLDivElement | null>(null);
  const organizerRef = useRef<HTMLDivElement | null>(null);

  const toggleRole = (role: 'participant' | 'organizer') => {
    setOpenRole((prev) => (prev === role ? null : role));
  };

  const jumpToSection = (role: 'participant' | 'organizer') => {
    setOpenRole(role);
    window.setTimeout(() => {
      const target = role === 'participant' ? participantRef.current : organizerRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [mine, pub] = await Promise.all([
        listMyCommunities(vkId).catch(() => []),
        listPublicCommunities(vkId).catch(() => []),
      ]);
      setMyItems(mine);
      setPublicItems(pub);

      const allIds = [...mine.map((x) => x.vk_group_id), ...pub.map((x) => x.vk_group_id)];
      if (allIds.length > 0) {
        const fetched = await fetchGroupsInfoByIds(allIds);
        if (Object.keys(fetched).length > 0) {
          setGroupMeta((prev) => ({ ...prev, ...fetched }));
          for (const g of Object.values(fetched)) {
            rememberConnectedGroup(g.id, g.name);
          }
          setSavedNames(loadSavedNames());
        }
      }
    } finally {
      setLoadingCatalog(false);
    }
  }, [vkId]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const adminItems = myItems.filter((item) => item.role === 'admin');
  const participantItems = myItems.filter((item) => item.role !== 'admin');

  const handleSelectGroup = async () => {
    if (connecting) return;
    setConnecting(true);
    try {
      const selectedGroupId = await addAppToCommunity();
      rememberConnectedGroup(selectedGroupId);
      await onConnected(selectedGroupId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.toLowerCase().includes('cancel') && !msg.toLowerCase().includes('user denied')) {
        onError(msg || 'Не удалось подключить сообщество.');
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleLoadMyGroups = async () => {
    if (loadingMyGroups) return;
    setLoadingMyGroups(true);
    try {
      const groups = await fetchMyAdminGroups();
      setVkAdminGroups(groups);
      for (const g of groups) {
        rememberConnectedGroup(g.id, g.name);
      }
      setSavedNames(loadSavedNames());
      if (groups.length === 0) {
        onError('У вас пока нет сообществ, где вы администратор. Создайте группу по кнопке ниже.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.toLowerCase().includes('cancel') && !msg.toLowerCase().includes('user denied')) {
        onError(msg || 'Не удалось загрузить список сообществ');
      }
    } finally {
      setLoadingMyGroups(false);
    }
  };

  const handleOpenGroup = async (gid: number, asAdmin: boolean, name?: string) => {
    if (openingId !== null) return;
    setOpeningId(gid);
    try {
      rememberConnectedGroup(gid, name);
      await onOpenExisting(gid, asAdmin);
    } finally {
      setOpeningId(null);
    }
  };

  const handleLeaveContest = async (gid: number) => {
    if (leavingId !== null) return;
    if (!confirm('Убрать этот конкурс из вашего списка? Ваши работы и рецензии в истории сохранятся.')) return;
    setLeavingId(gid);
    try {
      await leaveCommunity(vkId, gid);
      setMyItems((prev) => prev.filter((x) => x.vk_group_id !== gid));
      void loadCatalog();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось выйти из конкурса');
    } finally {
      setLeavingId(null);
    }
  };

  const handleJoinByLink = async () => {
    const gid = parseGroupIdInput(joinRef);
    if (gid <= 0) {
      onError('Вставьте ссылку-приглашение в игру или ID сообщества (например, 123456789)');
      return;
    }
    setJoinRef('');
    await handleOpenGroup(gid, false);
  };
  const renderContestCard = (
    item: CommunityCatalogItem,
    options: { asAdmin: boolean; showLeave?: boolean; actionLabel: string }
  ) => {
    const meta = groupMeta[item.vk_group_id];
    const title = meta?.name || savedNames[item.vk_group_id] || `Сообщество club${item.vk_group_id}`;
    const terms = termsFor(item.format);
    const parsedTheme = item.last_game ? parseGameTheme(item.last_game.theme).title : null;
    const statusInfo = describeGameStatus(item.last_game);
    const orgName = item.organizer
      ? [item.organizer.first_name, item.organizer.last_name].filter(Boolean).join(' ') || `id${item.organizer.vk_id}`
      : null;

    return (
      <div key={item.vk_group_id} className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {meta?.photo_url ? (
              <img src={meta.photo_url} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-800/10 font-ui text-sm font-bold text-emerald-900">
                {title.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-ui truncate text-sm font-semibold text-stone-900">{title}</p>
              <p className="font-ui text-[11px] text-stone-500">Формат: {terms.formatLabel}</p>
            </div>
          </div>

          {options.showLeave && (
            <button
              type="button"
              onClick={() => void handleLeaveContest(item.vk_group_id)}
              disabled={leavingId === item.vk_group_id}
              title="Выйти из списка конкурса (работы сохранятся)"
              aria-label="Выйти из списка конкурса"
              className="rounded-lg p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
            >
              {leavingId === item.vk_group_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            </button>
          )}
        </div>

        <div className="mt-2.5 space-y-1 border-t border-stone-100 pt-2.5 text-xs">
          {parsedTheme && item.last_game && (
            <p className="font-ui font-medium text-stone-800">
              Выпуск №{item.last_game.number}: «{parsedTheme}»
            </p>
          )}

          <p
            className={`font-ui flex items-center gap-1.5 text-[11px] font-medium ${
              statusInfo.tone === 'green'
                ? 'text-emerald-700'
                : statusInfo.tone === 'amber'
                  ? 'text-amber-700'
                  : 'text-stone-500'
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            {statusInfo.label}
          </p>

          {orgName && item.organizer && (
            <p className="font-ui flex items-center gap-1.5 text-[11px] text-stone-500">
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-stone-400" />
              <span>Организатор:</span>
              <a
                href={`${VK_PROFILE_BASE}${item.organizer.vk_id}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-emerald-800 underline-offset-2 hover:underline"
              >
                {orgName}
              </a>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleOpenGroup(item.vk_group_id, options.asAdmin, title)}
          disabled={openingId !== null}
          className="btn-primary mt-3 flex w-full items-center justify-center gap-1.5 py-2 text-xs"
        >
          {openingId === item.vk_group_id ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <>
              <span>{options.actionLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-2xl bg-emerald-900 px-6 py-7 text-center text-white shadow-md">
        <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-emerald-100 ring-1 ring-white/20">
          <Trophy className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Турнир талантов</h1>
        <p className="font-ui mx-auto mt-2.5 max-w-md text-xs leading-relaxed text-white/90 sm:text-sm">
          Площадка честных творческих конкурсов ВКонтакте. Делитесь стихами, рассказами, фотографиями и рисунками, голосуйте за лучшие работы инкогнито и собирайте свой творческий сборник.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => jumpToSection('participant')}
            className="font-ui inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-stone-900 shadow-sm transition hover:bg-stone-100"
          >
            <Users className="h-3.5 w-3.5 text-emerald-800" />
            Турниры и участие
          </button>
          <button
            type="button"
            onClick={() => jumpToSection('organizer')}
            className="font-ui inline-flex items-center gap-1.5 rounded-xl bg-black/20 px-4 py-2 text-xs font-medium text-white ring-1 ring-white/30 transition hover:bg-black/30"
          >
            <Feather className="h-3.5 w-3.5 text-amber-300" />
            Организаторам
          </button>
          <button
            type="button"
            onClick={() => setAboutOpen((prev) => !prev)}
            className="font-ui inline-flex items-center gap-1.5 rounded-xl bg-black/25 px-3.5 py-2 text-xs font-medium text-white/90 ring-1 ring-white/20 transition hover:bg-black/35"
          >
            <HelpCircle className="h-3.5 w-3.5 text-amber-200" />
            Как всё устроено
          </button>
        </div>

        {aboutOpen && (
          <div className="font-ui mx-auto mt-4 max-w-md rounded-xl bg-black/25 p-4 text-left text-xs text-white ring-1 ring-white/20">
            <p className="font-semibold text-white">Три шага каждого турнира:</p>
            <ul className="mt-2 space-y-1.5 text-white/90">
              <li>
                <span className="font-semibold text-amber-300">1. Приём работ инкогнито:</span> авторы отправляют стихи, прозу, фото или рисунки по теме выпуска — имена скрыты.
              </li>
              <li>
                <span className="font-semibold text-amber-300">2. Тайное голосование:</span> участники читают, смотрят, голосуют сердцем и оставляют анонимные рецензии.
              </li>
              <li>
                <span className="font-semibold text-amber-300">3. Итоги и сборник:</span> имена раскрываются, определяются победители, а все работы сохраняются в личный сборник автора.
              </li>
            </ul>
          </div>
        )}
      </section>
      <div ref={participantRef} className="card overflow-hidden border-emerald-200">
        <button
          type="button"
          onClick={() => toggleRole('participant')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <Users className="h-5 w-5" />
            </span>
            <span>
              <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
                Для участников
                {participantItems.length > 0 && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                    {participantItems.length}
                  </span>
                )}
              </span>
              <span className="font-ui block text-xs text-stone-500">Мои конкурсы, открытые игры и вход по приглашению</span>
            </span>
          </span>
          {openRole === 'participant' ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-stone-400" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-stone-400" />
          )}
        </button>

        {openRole === 'participant' && (
          <div className="space-y-4 border-t border-stone-100 p-5">
            {loadingCatalog ? (
              <p className="font-ui text-center text-xs text-stone-400">Загружаем конкурсы…</p>
            ) : (
              <>
                {participantItems.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="font-ui text-xs font-semibold uppercase tracking-wide text-emerald-900">
                      Мои конкурсы ({participantItems.length})
                    </p>
                    {participantItems.map((item) =>
                      renderContestCard(item, {
                        asAdmin: false,
                        showLeave: true,
                        actionLabel: item.status === 'pending' ? 'Проверить заявку' : 'Перейти в конкурс',
                      })
                    )}
                  </div>
                )}

                {publicItems.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="font-ui flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      Открытые конкурсы ({publicItems.length})
                    </p>
                    {publicItems.map((item) =>
                      renderContestCard(item, {
                        asAdmin: false,
                        showLeave: false,
                        actionLabel: 'Присоединиться к конкурсу',
                      })
                    )}
                  </div>
                )}

                {participantItems.length === 0 && publicItems.length === 0 && (
                  <p className="font-ui rounded-xl bg-stone-50 p-3 text-center text-xs text-stone-500">
                    У вас пока нет активных конкурсов. Перейдите по кнопке из приглашения организатора или вставьте ссылку ниже.
                  </p>
                )}
              </>
            )}

            <div className="border-t border-stone-100 pt-3.5">
              <p className="font-ui text-xs font-medium text-stone-600">Запасной вход по ссылке или ID сообщества</p>
              <div className="mt-2 flex gap-2">
                <input
                  value={joinRef}
                  onChange={(e) => setJoinRef(e.target.value)}
                  placeholder="Ссылка из приглашения или ID сообщества…"
                  className="input flex-1 text-xs"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleJoinByLink();
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleJoinByLink()}
                  disabled={!joinRef.trim() || openingId !== null}
                  className="btn-secondary shrink-0 px-3 text-xs"
                >
                  <LogIn className="h-4 w-4" />
                  Войти
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div ref={organizerRef} className="card overflow-hidden border-stone-200">
        <button
          type="button"
          onClick={() => toggleRole('organizer')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <Feather className="h-5 w-5" />
            </span>
            <span>
              <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
                Для организаторов
                {adminItems.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                    {adminItems.length}
                  </span>
                )}
              </span>
              <span className="font-ui block text-xs text-stone-500">Управление своими сообществами и запуск конкурсов</span>
            </span>
          </span>
          {openRole === 'organizer' ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-stone-400" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-stone-400" />
          )}
        </button>

        {openRole === 'organizer' && (
          <div className="space-y-4 border-t border-stone-100 p-5">
            {adminItems.length > 0 && (
              <div className="space-y-2.5">
                <p className="font-ui text-xs font-semibold uppercase tracking-wide text-amber-900">
                  Ваши сообщества ({adminItems.length})
                </p>
                {adminItems.map((item) =>
                  renderContestCard(item, {
                    asAdmin: true,
                    showLeave: false,
                    actionLabel: 'Управлять конкурсом',
                  })
                )}
              </div>
            )}

            <p className="font-ui text-xs leading-relaxed text-stone-600">
              Выберите группу ВКонтакте, в которой вы являетесь администратором. Приложение добавится в меню вашего сообщества, и вы сразу сможете запустить свой конкурс.
            </p>

            <div className="space-y-2 rounded-xl bg-stone-50 p-3.5 text-xs text-stone-600">
              <p className="font-ui flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                Первый пробный выпуск (до 10 участников) — бесплатно
              </p>
              <p className="font-ui flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                Анонимный приём работ, голосование и автоматический подсчёт итогов
              </p>
              <p className="font-ui flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                Вы автоматически станете главным организатором турнира в своей группе
              </p>
            </div>

            <button onClick={handleSelectGroup} disabled={connecting} className="btn-primary w-full py-3 text-sm">
              {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4" />}
              {connecting ? 'Подключаем сообщество…' : 'Выбрать моё сообщество в ВК'}
            </button>

            <div>
              <button
                type="button"
                onClick={() => void handleLoadMyGroups()}
                disabled={loadingMyGroups}
                className="btn-secondary w-full justify-center py-2.5 text-xs"
              >
                {loadingMyGroups ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListFilter className="h-4 w-4 text-emerald-700" />}
                {loadingMyGroups ? 'Загружаем список групп…' : 'Показать мои сообщества ВК (если уже подключали)'}
              </button>

              {vkAdminGroups && vkAdminGroups.length > 0 && (
                <div className="mt-3 space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <p className="font-ui mb-2 text-[11px] font-medium text-stone-500">
                    Нажмите на нужную группу для входа:
                  </p>
                  {vkAdminGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => void handleOpenGroup(g.id, true, g.name)}
                      disabled={openingId !== null}
                      className="font-ui flex w-full items-center justify-between rounded-lg border border-stone-200 bg-white px-3 py-2 text-left text-xs font-medium text-stone-800 transition hover:border-emerald-400 hover:bg-emerald-50"
                    >
                      <span className="truncate">{g.name}</span>
                      {openingId === g.id ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-700" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 border-t border-stone-100 pt-4 text-center">
              <p className="font-ui text-xs text-stone-500">Ещё нет своего сообщества или клуба?</p>
              <a
                href={CREATE_GROUP_URL}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary mt-2 inline-flex w-full justify-center py-2.5 text-xs"
              >
                <PlusCircle className="h-4 w-4 text-emerald-700" />
                Создать сообщество в ВК
                <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
              </a>
              <p className="font-ui mt-1.5 text-[11px] text-stone-400">
                Создайте группу за 1 минуту, вернитесь сюда и нажмите «Выбрать моё сообщество в ВК».
              </p>
            </div>
          </div>
        )}
      </div>

      {isSuperAdmin && (
        <div className="card border-amber-200 bg-amber-50/40 p-4">
          <p className="font-ui mb-2.5 text-xs font-medium text-amber-900">Режим владельца платформы</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={onOpenTestStand} className="btn-secondary flex-1 text-xs">
              <FlaskConical className="h-3.5 w-3.5 text-emerald-700" />
              Тестовый стенд (группа 0)
            </button>
            <button onClick={onOpenPlatform} className="btn-secondary flex-1 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />
              Пульт платформы
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
