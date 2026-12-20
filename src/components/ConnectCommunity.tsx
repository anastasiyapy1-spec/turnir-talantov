import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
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
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { RoleGuidesModal } from '@/components/RoleGuidesModal';
import { leaveCommunity, listMyCommunities, listPublicCommunities, type CommunityCatalogItem } from '@/lib/api';
import { formatMsk, phaseOfGame } from '@/lib/phase';
import { termsFor } from '@/lib/terms';
import { parseGameTheme } from '@/lib/themeImage';
import { addAppToCommunity, fetchGroupsInfoByIds, fetchMyAdminGroups, type VkAdminGroup } from '@/lib/vk';

const SAVED_GROUPS_KEY = 'turnir_connected_groups_v1';
const SAVED_NAMES_KEY = 'turnir_connected_names_v1';
const APP_ID_SELF = 54945253;
const CREATE_GROUP_URL = ['https://vk.com', 'groups?w=groups_create'].join('/');
const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

// Вставьте сюда ваши ссылки на документы в сообществе ВК:
const PRIVACY_URL = ['https://vk.com', 'club229628191'].join('/');
const TERMS_URL = ['https://vk.com', 'club229628191'].join('/');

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

  const renderContestCard = (
    item: CommunityCatalogItem,
    options: { asAdmin: boolean; showLeave?: boolean; actionLabel: string }
  ) => {
    const meta = groupMeta[item.vk_group_id];
    const isVirtual = item.vk_group_id >= 800000000;
    const title =
      meta?.name ||
      savedNames[item.vk_group_id] ||
      (isVirtual ? `Клуб / группа №${item.vk_group_id}` : `Сообщество club${item.vk_group_id}`);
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
              <p className="font-ui text-[11px] text-stone-500">
                {isVirtual ? 'Клуб без группы ВК' : 'Сообщество ВК'} · {terms.formatLabel}
              </p>
            </div>
          </div>

          {options.showLeave && (
            <button
              type="button"
              onClick={() => void handleLeaveContest(item.vk_group_id)}
              disabled={leavingId === item.vk_group_id}
              title="Выйти из списка конкурса (работы сохранятся)"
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
            <span>{statusInfo.label}</span>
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
            <span className="inline-flex items-center gap-1.5">
              <span>{options.actionLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
      </div>
    );
  };

  const alreadyAdminIds = new Set(adminItems.map((i) => i.vk_group_id));
