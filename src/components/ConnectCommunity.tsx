import {
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Feather,
  FileText,
  Flame,
  FlaskConical,
  ListFilter,
  Loader2,
  LogIn,
  PlusCircle,
  Shield,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ContestCatalogCard } from '@/components/ContestCatalogCard';
import { RoleGuidesModal } from '@/components/RoleGuidesModal';
import { leaveCommunity, listMyCommunities, listPublicCommunities, type CommunityCatalogItem } from '@/lib/api';
import { addAppToCommunity, fetchGroupsInfoByIds, fetchMyAdminGroups, type VkAdminGroup } from '@/lib/vk';
import type { HubCategory } from '@/lib/types';

const SAVED_GROUPS_KEY = 'turnir_connected_groups_v1';
const SAVED_NAMES_KEY = 'turnir_connected_names_v1';
const APP_ID_SELF = 54945253;
const CREATE_GROUP_URL = ['https://vk.com', 'groups?w=groups_create'].join('/');

const PRIVACY_URL = 'http://vk.ru' + '/@-243997041-politika-konfidencialnosti';
const TERMS_URL = 'https://vk.ru' + '/@-243997041-polzovatelskoe-soglashenie-publichnaya-oferta';

const HUB_TABS: Array<{ id: HubCategory; label: string; emoji: string }> = [
  { id: 'all', label: 'Все', emoji: '🔥' },
  { id: 'music', label: 'Творчество и музыка', emoji: '🎤' },
  { id: 'pets', label: 'Битва хвостиков', emoji: '🐾' },
  { id: 'craft', label: 'Рукоделие и уют', emoji: '🧶' },
  { id: 'golden_hands', label: 'Золотые руки 50+', emoji: '🌻' },
  { id: 'sport', label: 'Спорт и ЗОЖ', emoji: '⚡' },
  { id: 'ai_art', label: 'Нейро-арт и ИИ', emoji: '🤖' },
  { id: 'business', label: 'Бизнес и мастера', emoji: '💼' },
  { id: 'kids', label: 'Детские и семейные', emoji: '🎈' },
];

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

  const [selectedHub, setSelectedHub] = useState<HubCategory>('all');
  const [loadingMyGroups, setLoadingMyGroups] = useState(false);
  const [vkAdminGroups, setVkAdminGroups] = useState<VkAdminGroup[] | null>(null);
  const [joinRef, setJoinRef] = useState('');
  const [openRole, setOpenRole] = useState<'participant' | 'organizer' | null>('participant');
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

      const allIds = [...mine.map((x) => x.vk_group_id), ...pub.map((x) => x.vk_group_id)].filter(
        (id) => typeof id === 'number' && id > 0 && id < 800000000
      );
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
    setLoadingCatalog(true);
    try {
      const [mine, pub] = await Promise.all([
        listMyCommunities(vkId),
        listPublicCommunities(vkId),
      ]);
      setMyItems(mine);
      setPublicItems(pub);

      const allIds = [...mine.map((x) => x.vk_group_id), ...pub.map((x) => x.vk_group_id)].filter(
        (id) => typeof id === 'number' && id > 0 && id < 800000000
      );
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
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось загрузить площадки');
    } finally {
      setLoadingCatalog(false);
    }
  }, [vkId, onError]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const adminItems = myItems.filter((item) => item.role === 'admin');
  const participantItems = myItems.filter((item) => item.role !== 'admin');

  const matchesHub = (item: CommunityCatalogItem) => {
    if (selectedHub === 'all') return true;
    const fmt = item.format || '';
    const theme = (item.last_game?.theme || '').toLowerCase();
    if (selectedHub === 'music') return fmt === 'music' || fmt === 'audio' || fmt === 'song_lyrics' || fmt === 'poetry';
    if (selectedHub === 'pets') return theme.includes('хвост') || theme.includes('питом') || theme.includes('кот') || theme.includes('собак');
    if (selectedHub === 'craft') return fmt === 'craft' || fmt === 'creative' || theme.includes('рукодел') || theme.includes('уют');
    if (selectedHub === 'golden_hands') return theme.includes('дач') || theme.includes('урожа') || theme.includes('рецепт') || theme.includes('рук');
    if (selectedHub === 'sport') return fmt === 'sport' || theme.includes('спорт') || theme.includes('марафон') || theme.includes('шаг');
    if (selectedHub === 'ai_art') return fmt === 'ai_art' || fmt === 'photo' || theme.includes('нейро') || theme.includes('ии');
    if (selectedHub === 'business') return fmt === 'business' || theme.includes('мастер') || theme.includes('бизнес');
    if (selectedHub === 'kids') return theme.includes('дет') || theme.includes('сад') || theme.includes('класс') || theme.includes('школ');
    return true;
  };

  const filteredPublicItems = publicItems.filter(matchesHub);
  const filteredParticipantItems = participantItems.filter(matchesHub);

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
       <div className="card cyber-hero relative overflow-hidden p-5 text-white">
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-ui text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Арена талантов и баттлов
            </span>
            <h2 className="font-ui text-lg font-bold leading-snug text-white">
              Побеждай в турнирах или запусти свой за 1 минуту
            </h2>
            <p className="font-ui text-xs text-slate-300">
              Честное голосование, авто-дипломы, видеоклипы и живые клубы без лишней рутины.
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg">
            <Trophy className="h-6 w-6" />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setGuideRole('participant')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-ui text-[11px] font-medium text-white backdrop-blur-xs transition hover:bg-white/20"
          >
            <BookOpen className="h-3.5 w-3.5 text-emerald-300" />
            <span>Участникам: как играть</span>
          </button>
          <button
            type="button"
            onClick={() => setGuideRole('organizer')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-ui text-[11px] font-medium text-white backdrop-blur-xs transition hover:bg-white/20"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-300" />
            <span>Организаторам: старт</span>
          </button>
        </div>
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {HUB_TABS.map((hub) => {
          const active = selectedHub === hub.id;
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => setSelectedHub(hub.id)}
               className={`font-ui inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active ? 'hub-pill-active' : 'hub-pill'
              }`}
            >
              <span>{hub.emoji}</span>
              <span>{hub.label}</span>
            </button>
          );
        })}
      </div>

      <div className="card overflow-hidden border-emerald-200">
        <button
          type="button"
          onClick={() => toggleRole('participant')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50/50"
        >
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-xs">
              <Users className="h-5 w-5" />
            </span>
            <span>
              <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
                <span>Витрина турниров</span>
                {participantItems.length + publicItems.length > 0 && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                    {participantItems.length + publicItems.length}
                  </span>
                )}
              </span>
              <span className="font-ui block text-xs text-stone-500">Мои конкурсы, открытые баттлы и вход по ссылке</span>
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
              <div className="flex items-center justify-center gap-2 py-4 font-ui text-xs text-stone-400">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                <span>Загружаем активные турниры…</span>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredParticipantItems.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="font-ui text-xs font-semibold uppercase tracking-wide text-emerald-700">
                      Мои конкурсы ({filteredParticipantItems.length})
                    </p>
                    {filteredParticipantItems.map((item) => (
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

                {filteredPublicItems.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="font-ui flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-600">
                      <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                      <span>Открытые баттлы ({filteredPublicItems.length})</span>
                    </p>
                    {filteredPublicItems.map((item) => (
                      <ContestCatalogCard
                        key={item.vk_group_id}
                        item={item}
                        meta={groupMeta[item.vk_group_id]}
                        savedName={savedNames[item.vk_group_id]}
                        asAdmin={false}
                        showLeave={false}
                        actionLabel="Участвовать в турнире"
                        isOpening={openingId === item.vk_group_id}
                        isLeaving={false}
                        onOpen={(id, adm, ttl) => void handleOpenGroup(id, adm, ttl)}
                        onLeave={() => {}}
                      />
                    ))}
                  </div>
                )}

                {filteredParticipantItems.length === 0 && filteredPublicItems.length === 0 && (
                  <div className="space-y-2 rounded-xl bg-stone-50 p-3.5 text-center">
                    <p className="font-ui text-xs text-stone-500">
                      {selectedHub === 'all'
                        ? 'Пока нет активных турниров в списке. Войдите по ссылке-приглашению ниже или создайте свой конкурс!'
                        : 'В этой категории пока нет активных баттлов — выберите «Все» или запустите свой!'}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadCatalog()}
                      className="font-ui text-xs font-semibold text-emerald-700 underline"
                    >
                      Обновить список
                    </button>
                  </div>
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
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50/50"
        >
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
              <Feather className="h-5 w-5" />
            </span>
            <span>
              <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
                <span>Кабинет организатора</span>
                {adminItems.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                    {adminItems.length}
                  </span>
                )}
              </span>
              <span className="font-ui block text-xs text-stone-500">
                Мои площадки, запуск турниров и клубов без группы ВК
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
                <span>Создать клуб / турнир (без сообщества ВК)</span>
              </button>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <p className="font-ui text-xs font-semibold text-emerald-950">
                  Название вашего клуба, сообщества или студии
                </p>
                <input
                  value={customClubTitle}
                  onChange={(e) => setCustomClubTitle(e.target.value)}
                  placeholder="Например: Битва фотографов, Клуб «Золотые руки» или 3 «Б»"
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
