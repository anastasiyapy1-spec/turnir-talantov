import {
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Feather,
  FileText,
  FlaskConical,
  ListFilter,
  Loader2,
  LogIn,
  PlusCircle,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ContestCatalogCard } from '@/components/ContestCatalogCard';
import { RoleGuidesModal } from '@/components/RoleGuidesModal';
import { leaveCommunity, listMyCommunities, listPublicCommunities, type CommunityCatalogItem } from '@/lib/api';
import { addAppToCommunity, fetchGroupsInfoByIds, fetchMyAdminGroups, type VkAdminGroup } from '@/lib/vk';

const SAVED_GROUPS_KEY = 'turnir_connected_groups_v1';
const SAVED_NAMES_KEY = 'turnir_connected_names_v1';
const APP_ID_SELF = 54945253;
const CREATE_GROUP_URL = ['https://vk.com', 'groups?w=groups_create'].join('/');

// Ваши ссылки на документы в сообществе ВК:
const PRIVACY_URL = ['http://vk.ru/@-243997041-politika-konfidencialnosti'].join('/');
const TERMS_URL = ['https://vk.ru/@-243997041-polzovatelskoe-soglashenie-publichnaya-oferta'].join('/');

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

interface Props {
  vkId: string;
  isSuperAdmin: boolean;
  onConnected: (newGroupId: number) => Promise<void>;
  onOpenExisting: (existingGroupId: number, asAdmin: boolean) => Promise<void>;
  onOpenTestStand: () => void;
  onOpenPlatform: () => void;
  onOpenOnboarding?: () => void;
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
  const [guideRole, setGuideRole] = useState<'participant' | 'organizer' | null>(null);

  const [showCustomClubForm, setShowCustomClubForm] = useState(false);
  const [customClubTitle, setCustomClubTitle] = useState('');

  const toggleRole = (role: 'participant' | 'organizer') => {
    setOpenRole((prev) => (prev === role ? null : role));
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

      const allIds = [...mine.map((x) => x.vk_group_id), ...pub.map((x) => x.vk_group_id)].filter((id) => id < 800000000);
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

  const handleCreateCustomClub = async () => {
    const cleanTitle = customClubTitle.trim();
    if (!cleanTitle || connecting) return;
    setConnecting(true);
    try {
      const virtualId = Math.floor(800000000 + Math.random() * 190000000);
      rememberConnectedGroup(virtualId, cleanTitle);
      setSavedNames(loadSavedNames());
      setCustomClubTitle('');
      setShowCustomClubForm(false);
      await onConnected(virtualId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось создать клуб');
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
        onError('У вас пока нет сообществ ВК, где вы администратор. Вы можете создать клуб/класс без группы ВК.');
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
      onError('Вставьте ссылку-приглашение в конкурс или ID площадки');
      return;
    }
    setJoinRef('');
    await handleOpenGroup(gid, false);
  };

  const alreadyAdminIds = new Set(adminItems.map((i) => i.vk_group_id));
  const unenteredVkGroups = (vkAdminGroups || []).filter((g) => !alreadyAdminIds.has(g.id));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setGuideRole('participant')}
          className="btn-secondary justify-center py-2 text-[11px]"
        >
          <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
          <span>Участникам: как играть</span>
        </button>
        <button
          type="button"
          onClick={() => setGuideRole('organizer')}
          className="btn-secondary justify-center py-2 text-[11px]"
        >
          <BookOpen className="h-3.5 w-3.5 text-amber-700" />
          <span>Организаторам: старт</span>
        </button>
      </div>

      <div className="card overflow-hidden border-emerald-200">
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
                <span>Для участников</span>
                {participantItems.length > 0 && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                    {participantItems.length}
                  </span>
                )}
              </span>
              <span className="font-ui block text-xs text-stone-500">Мои конкурсы, открытые конкурсы и вход по ссылке</span>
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
              <div className="space-y-4">
                {participantItems.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="font-ui text-xs font-semibold uppercase tracking-wide text-emerald-900">
                      Мои конкурсы ({participantItems.length})
                    </p>
                    {participantItems.map((item) => (
                      <ContestCatalogCard
                        key={item.vk_group_id}
                        item={item}
                        meta={groupMeta[item.vk_group_id]}
                        savedName={savedNames[item.vk_group_id]}
                        asAdmin={false}
                        showLeave={true}
                        actionLabel={item.status === 'pending' ? 'Проверить заявку' : 'Перейти в конкурс'}
                        isOpening={openingId === item.vk_group_id}
                        isLeaving={leavingId === item.vk_group_id}
                        onOpen={(id, adm, ttl) => void handleOpenGroup(id, adm, ttl)}
                        onLeave={(id) => void handleLeaveContest(id)}
                      />
                    ))}
                  </div>
                )}

                {publicItems.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="font-ui flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      <span>Открытые конкурсы ({publicItems.length})</span>
                    </p>
                    {publicItems.map((item) => (
                      <ContestCatalogCard
                        key={item.vk_group_id}
                        item={item}
                        meta={groupMeta[item.vk_group_id]}
                        savedName={savedNames[item.vk_group_id]}
                        asAdmin={false}
                        showLeave={false}
                        actionLabel="Присоединиться к конкурсу"
                        isOpening={openingId === item.vk_group_id}
                        isLeaving={false}
                        onOpen={(id, adm, ttl) => void handleOpenGroup(id, adm, ttl)}
                        onLeave={() => {}}
                      />
                    ))}
                  </div>
                )}

                {participantItems.length === 0 && publicItems.length === 0 && (
                  <p className="font-ui rounded-xl bg-stone-50 p-3 text-center text-xs text-stone-500">
                    У вас пока нет активных конкурсов. Перейдите по ссылке из приглашения организатора или вставьте её ниже.
                  </p>
                )}
              </div>
            )}

            <div className="border-t border-stone-100 pt-3.5">
              <p className="font-ui text-xs font-medium text-stone-600">Вход по ссылке или ID конкурса</p>
              <div className="mt-2 flex gap-2">
                <input
                  value={joinRef}
                  onChange={(e) => setJoinRef(e.target.value)}
                  placeholder="Вставьте ссылку из приглашения или ID…"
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
                  <span>Войти</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="card overflow-hidden border-stone-200">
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
                <span>Для организаторов</span>
                {adminItems.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                    {adminItems.length}
                  </span>
                )}
              </span>
              <span className="font-ui block text-xs text-stone-500">
                Мои площадки, запуск конкурсов и клубов без группы ВК
              </span>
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
                  Мои подключённые площадки ({adminItems.length})
                </p>
                {adminItems.map((item) => (
                  <ContestCatalogCard
                    key={item.vk_group_id}
                    item={item}
                    meta={groupMeta[item.vk_group_id]}
                    savedName={savedNames[item.vk_group_id]}
                    asAdmin={true}
                    showLeave={false}
                    actionLabel="Управлять конкурсом"
                    isOpening={openingId === item.vk_group_id}
                    isLeaving={false}
                    onOpen={(id, adm, ttl) => void handleOpenGroup(id, adm, ttl)}
                    onLeave={() => {}}
                  />
                ))}
              </div>
            )}

            {!showCustomClubForm ? (
              <button
                type="button"
                onClick={() => setShowCustomClubForm(true)}
                className="btn-primary w-full py-3 text-sm"
              >
                <Sparkles className="h-4 w-4" />
                <span>Создать клуб / класс / группу (без сообщества ВК)</span>
              </button>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <p className="font-ui text-xs font-semibold text-emerald-950">
                  Название вашего клуба, класса или группы
                </p>
                <input
                  value={customClubTitle}
                  onChange={(e) => setCustomClubTitle(e.target.value)}
                  placeholder="Например: группа «Котята», д/с №15 или 3 «Б» класс"
                  maxLength={100}
                  className="input bg-white text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCreateCustomClub()}
                    disabled={!customClubTitle.trim() || connecting}
                    className="btn-primary flex-1 py-2 text-xs"
                  >
                    {connecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span>Создать и открыть</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustomClubForm(false)}
                    className="btn-secondary px-3 py-2 text-xs"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSelectGroup()}
              disabled={connecting}
              className="btn-secondary w-full py-2.5 text-xs"
            >
              {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4 text-emerald-700" />}
              <span>{connecting ? 'Подключаем сообщество…' : 'Подключить сообщество ВКонтакте'}</span>
            </button>

            <div>
              <button
                type="button"
                onClick={() => void handleLoadMyGroups()}
                disabled={loadingMyGroups}
                className="btn-secondary w-full justify-center py-2 text-xs"
              >
                {loadingMyGroups ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListFilter className="h-4 w-4 text-emerald-700" />}
                <span>{loadingMyGroups ? 'Проверяем ваши группы ВК…' : 'Найти мои неподключённые группы ВК'}</span>
              </button>

              {vkAdminGroups !== null && (
                <div className="mt-3 space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-3">
                  {unenteredVkGroups.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="font-ui mb-2 text-[11px] font-medium text-stone-500">
                        Группы ВК, в которые вы ещё не входили ({unenteredVkGroups.length}):
                      </p>
                      {unenteredVkGroups.map((g) => (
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
                            <span className="shrink-0 text-emerald-700">Войти →</span>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="font-ui text-center text-[11px] text-stone-500">
                      Все ваши группы ВК уже отображаются выше в списке подключённых площадок.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-stone-100 pt-3 text-center">
              <a
                href={CREATE_GROUP_URL}
                target="_blank"
                rel="noreferrer"
                className="font-ui inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-emerald-800"
              >
                <PlusCircle className="h-3.5 w-3.5 text-emerald-700" />
                <span>Создать новое сообщество ВКонтакте</span>
                <ExternalLink className="h-3 w-3 text-stone-400" />
              </a>
            </div>
          </div>
        )}
      </div>

      {isSuperAdmin && (
        <div className="card border-amber-200 bg-amber-50/40 p-4">
          <p className="font-ui mb-2.5 text-xs font-medium text-amber-900">Режим владельца платформы</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onOpenTestStand} className="btn-secondary flex-1 text-xs">
              <FlaskConical className="h-3.5 w-3.5 text-emerald-700" />
              <span>Тестовый стенд (группа 0)</span>
            </button>
            <button type="button" onClick={onOpenPlatform} className="btn-secondary flex-1 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />
              <span>Пульт платформы</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-[11px] text-stone-400">
        <a
          href={PRIVACY_URL}
          target="_blank"
          rel="noreferrer"
          className="font-ui inline-flex items-center gap-1 underline-offset-2 hover:text-stone-600 hover:underline"
        >
          <Shield className="h-3 w-3" />
          <span>Политика конфиденциальности</span>
        </a>
        <span>•</span>
        <a
          href={TERMS_URL}
          target="_blank"
          rel="noreferrer"
          className="font-ui inline-flex items-center gap-1 underline-offset-2 hover:text-stone-600 hover:underline"
        >
          <FileText className="h-3 w-3" />
          <span>Пользовательское соглашение</span>
        </a>
      </div>

      {guideRole && <RoleGuidesModal role={guideRole} onClose={() => setGuideRole(null)} />}
    </div>
  );
}
