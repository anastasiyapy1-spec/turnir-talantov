import { ArrowRight, Building2, CheckCircle2, ExternalLink, Feather, FlaskConical, ListFilter, Loader2, LogIn, PlusCircle, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { addAppToCommunity, fetchMyAdminGroups, type VkAdminGroup } from '../lib/vk';

const SAVED_GROUPS_KEY = 'turnir_connected_groups_v1';
const SAVED_NAMES_KEY = 'turnir_connected_names_v1';
const CREATE_GROUP_URL = ['https://vk.com', 'groups?w=groups_create'].join('/');

export function loadSavedGroups(): number[] {
  try {
    const raw = localStorage.getItem(SAVED_GROUPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'number' && id > 0) : [];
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
  if (groupId <= 0) return;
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
  if (/^\d+$/.test(s)) return Number(s);
  const hashMatch = s.match(/(?:group|club|vk_group_id)[=_-]?(\d+)/i);
  if (hashMatch) return Number(hashMatch[1]);
  const clubMatch = s.match(/vk\.(?:com|ru)\/(?:club|public)(\d+)/i);
  if (clubMatch) return Number(clubMatch[1]);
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
  const [savedGroups] = useState<number[]>(() => loadSavedGroups());
  const [savedNames, setSavedNames] = useState<Record<number, string>>(() => loadSavedNames());
  const [joinRef, setJoinRef] = useState('');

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
        if (savedGroups.includes(g.id)) rememberConnectedGroup(g.id, g.name);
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

  const handleJoinByLink = async () => {
    const gid = parseGroupIdInput(joinRef);
    if (gid <= 0) {
      onError('Вставьте ссылку-приглашение или числовой ID сообщества (например, 123456789)');
      return;
    }
    setJoinRef('');
    await handleOpenGroup(gid, false);
  };
  return (
    <div className="space-y-4">
      {savedGroups.length > 0 && (
        <div className="card border-emerald-300 bg-emerald-50/40 p-5">
          <h3 className="font-ui text-sm font-semibold text-emerald-950">Ваши конкурсы и сообщества</h3>
          <p className="font-ui mt-1 text-xs text-stone-600">
            Нажмите на нужное сообщество, чтобы войти в его конкурс:
          </p>
          <div className="mt-3 space-y-2">
            {savedGroups.map((gid) => (
              <button
                key={gid}
                onClick={() => void handleOpenGroup(gid, false, savedNames[gid])}
                disabled={openingId !== null}
                className="btn-primary flex w-full items-center justify-between px-4 py-2.5 text-xs"
              >
                <span className="truncate">{savedNames[gid] || `Сообщество club${gid}`}</span>
                {openingId === gid ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <ArrowRight className="h-4 w-4 shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card p-5">
        <h3 className="font-ui text-sm font-semibold text-stone-900">Войти в конкурс как участник</h3>
        <p className="font-ui mt-1 text-xs text-stone-500">
          Вставьте ссылку-приглашение в игру или ID сообщества (например, <span className="font-mono">123456789</span>):
        </p>
        <div className="mt-3 flex gap-2">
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

      <div className="card border-emerald-200 p-6">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-800 text-white">
          <Feather className="h-6 w-6" />
        </div>
        <h2 className="text-center text-xl font-semibold text-stone-900">Организовать свой конкурс</h2>
        <p className="font-ui mx-auto mt-2 max-w-sm text-center text-sm leading-relaxed text-stone-500">
          Выберите группу ВКонтакте, в которой вы являетесь администратором. Приложение добавится в меню вашего сообщества, и вы сразу сможете запустить свой конкурс.
        </p>

        <div className="mt-5 space-y-2 rounded-xl bg-stone-50 p-4 text-xs text-stone-600">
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

        <button onClick={handleSelectGroup} disabled={connecting} className="btn-primary mt-5 w-full py-3 text-sm">
          {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4" />}
          {connecting ? 'Подключаем сообщество…' : 'Выбрать моё сообщество в ВК'}
        </button>

        <div className="mt-3">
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
