import { ArrowRight, Building2, CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Feather, FlaskConical, ListFilter, Loader2, LogIn, PlusCircle, ShieldCheck, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { addAppToCommunity, fetchMyAdminGroups, type VkAdminGroup } from '../lib/vk';

const SAVED_GROUPS_KEY = 'turnir_connected_groups_v1';
const SAVED_ADMIN_GROUPS_KEY = 'turnir_admin_groups_v1';
const SAVED_NAMES_KEY = 'turnir_connected_names_v1';
const APP_ID_SELF = 54945253;
const CREATE_GROUP_URL = ['https://vk.com', 'groups?w=groups_create'].join('/');

function cleanIdList(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((id): id is number => typeof id === 'number' && id > 0 && id !== APP_ID_SELF);
}

export function loadSavedGroups(): number[] {
  try {
    const raw = localStorage.getItem(SAVED_GROUPS_KEY);
    return raw ? cleanIdList(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function loadSavedAdminGroups(): number[] {
  try {
    const raw = localStorage.getItem(SAVED_ADMIN_GROUPS_KEY);
    return raw ? cleanIdList(JSON.parse(raw)) : [];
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

export function rememberConnectedGroup(groupId: number, name?: string, asAdmin = false) {
  if (groupId <= 0 || groupId === APP_ID_SELF) return;
  try {
    if (asAdmin) {
      const admins = loadSavedAdminGroups();
      if (!admins.includes(groupId)) {
        localStorage.setItem(SAVED_ADMIN_GROUPS_KEY, JSON.stringify([groupId, ...admins]));
      }
      const participants = loadSavedGroups().filter((id) => id !== groupId);
      localStorage.setItem(SAVED_GROUPS_KEY, JSON.stringify(participants));
    } else {
      const admins = loadSavedAdminGroups();
      if (!admins.includes(groupId)) {
        const current = loadSavedGroups();
        if (!current.includes(groupId)) {
          localStorage.setItem(SAVED_GROUPS_KEY, JSON.stringify([groupId, ...current]));
        }
      }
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

export function forgetParticipantGroup(groupId: number) {
  try {
    const next = loadSavedGroups().filter((id) => id !== groupId);
    localStorage.setItem(SAVED_GROUPS_KEY, JSON.stringify(next));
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
  isSuperAdmin: boolean;
  onConnected: (newGroupId: number) => Promise<void>;
  onOpenExisting: (existingGroupId: number, asAdmin: boolean) => Promise<void>;
  onOpenTestStand: () => void;
  onOpenPlatform: () => void;
  onError: (message: string) => void;
}

export function ConnectCommunity({
  isSuperAdmin,
  onConnected,
  onOpenExisting,
  onOpenTestStand,
  onOpenPlatform,
  onError,
}: Props) {
  const [connecting, setConnecting] = useState(false);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [loadingMyGroups, setLoadingMyGroups] = useState(false);
  const [vkAdminGroups, setVkAdminGroups] = useState<VkAdminGroup[] | null>(null);
  const [adminGroups, setAdminGroups] = useState<number[]>(() => loadSavedAdminGroups());
  const [participantGroups, setParticipantGroups] = useState<number[]>(() =>
    loadSavedGroups().filter((id) => !loadSavedAdminGroups().includes(id))
  );
  const [savedNames, setSavedNames] = useState<Record<number, string>>(() => loadSavedNames());
  const [joinRef, setJoinRef] = useState('');
  const [openRole, setOpenRole] = useState<'participant' | 'organizer' | null>(null);

  const toggleRole = (role: 'participant' | 'organizer') => {
    setOpenRole((prev) => (prev === role ? null : role));
  };

  const syncLists = () => {
    const admins = loadSavedAdminGroups();
    setAdminGroups(admins);
    setParticipantGroups(loadSavedGroups().filter((id) => !admins.includes(id)));
    setSavedNames(loadSavedNames());
  };

  const handleSelectGroup = async () => {
    if (connecting) return;
    setConnecting(true);
    try {
      const selectedGroupId = await addAppToCommunity();
      rememberConnectedGroup(selectedGroupId, undefined, true);
      syncLists();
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
      const allKnown = [...adminGroups, ...participantGroups];
      for (const g of groups) {
        if (allKnown.includes(g.id)) rememberConnectedGroup(g.id, g.name, true);
      }
      syncLists();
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
      rememberConnectedGroup(gid, name, asAdmin);
      syncLists();
      await onOpenExisting(gid, asAdmin);
    } finally {
      setOpeningId(null);
    }
  };

  const handleRemoveParticipantGroup = (gid: number) => {
    if (!confirm('Убрать этот конкурс из вашего списка? Ваши работы и рецензии в базе сохранятся.')) return;
    forgetParticipantGroup(gid);
    syncLists();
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
  return (
    <div className="space-y-3.5">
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
              <span className="font-ui block text-base font-semibold text-stone-900">Для участников</span>
              <span className="font-ui block text-xs text-stone-500">Войти в конкурс по ссылке или выбрать из своих</span>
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
            {participantGroups.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <p className="font-ui text-xs font-semibold text-emerald-950">Конкурсы, где вы участвуете</p>
                <p className="font-ui mt-0.5 text-[11px] text-stone-600">
                  Нажмите на конкурс для входа (или на корзину, чтобы убрать из списка):
                </p>
                <div className="mt-2.5 space-y-2">
                  {participantGroups.map((gid) => (
                    <div key={gid} className="flex items-center gap-1.5">
                      <button
                        onClick={() => void handleOpenGroup(gid, false, savedNames[gid])}
                        disabled={openingId !== null}
                        className="btn-primary flex flex-1 items-center justify-between px-4 py-2.5 text-xs"
                      >
                        <span className="truncate">{savedNames[gid] || `Сообщество club${gid}`}</span>
                        {openingId === gid ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                        ) : (
                          <ArrowRight className="h-4 w-4 shrink-0" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveParticipantGroup(gid)}
                        title="Выйти из списка этого конкурса (ваши работы сохранятся)"
                        aria-label="Выйти из списка конкурса"
                        className="btn-secondary shrink-0 p-2.5 text-stone-400 hover:border-red-200 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="font-ui text-xs font-semibold text-stone-800">Войти в конкурс по приглашению</p>
              <p className="font-ui mt-0.5 text-xs text-stone-500">
                Вставьте ссылку-приглашение в игру или ID сообщества (например, <span className="font-mono">123456789</span>):
              </p>
              <div className="mt-2.5 flex gap-2">
                <input
                  value={joinRef}
                  onChange={(e) => setJoinRef(e.target.value)}
                  placeholder="Ссылка на игру или ID сообщества…"
                  className="input flex-1 text-xs"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleJoinByLink();
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleJoinByLink()}
                  disabled={!joinRef.trim() || openingId !== null}
                  className="btn-primary shrink-0 px-3.5 text-xs"
                >
                  <LogIn className="h-4 w-4" />
                  Войти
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
              <span className="font-ui block text-base font-semibold text-stone-900">Для организаторов</span>
              <span className="font-ui block text-xs text-stone-500">Подключить своё сообщество и запустить конкурс</span>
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
            {adminGroups.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                <p className="font-ui text-xs font-semibold text-amber-950">Ваши сообщества (вы организатор)</p>
                <div className="mt-2.5 space-y-2">
                  {adminGroups.map((gid) => (
                    <button
                      key={gid}
                      onClick={() => void handleOpenGroup(gid, true, savedNames[gid])}
                      disabled={openingId !== null}
                      className="btn-primary flex w-full items-center justify-between px-4 py-2.5 text-xs"
                    >
                      <span className="truncate">{savedNames[gid] || `Сообщество club${gid}`}</span>
                      {openingId === gid ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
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
