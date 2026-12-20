import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  MessageCircleQuestion,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  clearAppErrors,
  getSuperAdminDashboard,
  superAdminDeleteCommunity,
  superAdminGrantPlan,
  superAdminListTickets,
  superAdminResolveTicket,
  type SupportTicketRow,
} from '@/lib/api';
import { formatMsk, PHASE_LABELS } from '@/lib/phase';
import { termsFor } from '@/lib/terms';
import type { SubscriptionPlan, SuperAdminDashboard } from '@/lib/types';
import { fetchGroupsInfoByIds, type VkAdminGroup } from '@/lib/vk';
import { SuperAdminPromoSection } from './SuperAdminPromoSection';

const VK_CLUB_BASE = ['https://vk.com', 'club'].join('/');
const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

interface Props {
  vkId: string;
  onInspectGroup?: (targetGroupId: number) => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

type PlatformSection = 'promos' | 'manual' | 'communities' | 'tickets' | 'errors' | null;

function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

function planLabel(plan: SubscriptionPlan, expiresAt: string | null): string {
  if (plan === 'free_trial') return 'Пробный';
  const name = plan === 'premium' ? 'Фестиваль' : 'Клубный';
  if (!expiresAt) return `${name} VIP`;
  const expYear = new Date(expiresAt).getFullYear();
  if (expYear >= 2090) return `${name} VIP`;
  return `${name} до ${formatDate(expiresAt)}`;
}

export function SuperAdminPanel({ vkId, onInspectGroup, onError, onSuccess }: Props) {
  const [data, setData] = useState<SuperAdminDashboard | null>(null);
  const [groupMeta, setGroupMeta] = useState<Record<number, VkAdminGroup>>({});
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [openSection, setOpenSection] = useState<PlatformSection>('tickets');

  const toggleSection = (sec: Exclude<PlatformSection, null>) => {
    setOpenSection((prev) => (prev === sec ? null : sec));
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, tList] = await Promise.all([
        getSuperAdminDashboard(vkId),
        superAdminListTickets(vkId).catch(() => []),
      ]);
      setData(dash);
      setTickets(tList);

      const ids = Array.from(
        new Set(
          [...dash.communities.map((c) => c.vk_group_id), ...tList.map((t) => t.vk_group_id)].filter(
            (id) => id > 0 && id < 800000000
          )
        )
      );
      if (ids.length > 0) {
        const fetched = await fetchGroupsInfoByIds(ids).catch(() => ({}));
        if (Object.keys(fetched).length > 0) {
          setGroupMeta((prev) => ({ ...prev, ...fetched }));
        }
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось загрузить пульт');
    } finally {
      setLoading(false);
    }
  }, [vkId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>, okText: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      onSuccess(okText);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="card p-8 text-center">
        <p className="font-ui text-sm text-stone-500">Загрузка пульта платформы…</p>
      </div>
    );
  }

  if (!data) return null;

  const openTicketsCount = tickets.filter((t) => t.status === 'open').length;

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            <span>Пульт платформы «Турнир талантов»</span>
          </h2>
          <button type="button" onClick={() => void load()} disabled={loading} className="btn-secondary px-3 py-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Обновить</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl bg-stone-50 p-3 text-center">
            <p className="text-2xl font-bold text-stone-900">{data.stats.communities_total}</p>
            <p className="font-ui text-xs text-stone-500">Площадок</p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3 text-center">
            <p className="text-2xl font-bold text-emerald-800">{data.stats.paid_active}</p>
            <p className="font-ui text-xs text-emerald-700">Активных подписок</p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3 text-center">
            <p className="text-2xl font-bold text-stone-900">{data.stats.games_total}</p>
            <p className="font-ui text-xs text-stone-500">Выпусков проведено</p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3 text-center">
            <p className="text-2xl font-bold text-stone-900">{data.stats.users_total}</p>
            <p className="font-ui text-xs text-stone-500">Пользователей</p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('tickets')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <MessageCircleQuestion className="h-4 w-4 text-emerald-700" />
            <span>Обращения в техподдержку</span>
            {openTicketsCount > 0 && (
              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
                {openTicketsCount}
              </span>
            )}
          </span>
          {openSection === 'tickets' ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openSection === 'tickets' && (
          <div className="border-t border-stone-100 p-5">
            {tickets.length === 0 ? (
              <p className="font-ui text-xs text-stone-400">Обращений пока нет.</p>
            ) : (
              <div className="space-y-2.5">
                {tickets.map((t) => {
                  const ticketGroupName = t.vk_group_id > 0 ? groupMeta[t.vk_group_id]?.name : undefined;
                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl border p-3 text-xs ${
                        t.status === 'open' ? 'border-emerald-200 bg-emerald-50/40' : 'border-stone-200 bg-stone-50/60 opacity-80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <a
                            href={`${VK_PROFILE_BASE}${t.vk_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-ui font-semibold text-emerald-900 hover:underline"
                          >
                            {[t.first_name, t.last_name].filter(Boolean).join(' ') || `id${t.vk_id}`}
                          </a>
                          {t.vk_group_id > 0 && (
                            <span className="ml-1.5 text-stone-500">
                              · {ticketGroupName ? `${ticketGroupName} (${t.vk_group_id})` : `площадка ${t.vk_group_id}`}
                            </span>
                          )}
                        </div>
                        <span className="text-stone-400">{formatMsk(t.created_at)}</span>
                      </div>
                      {t.subject && <p className="font-ui mt-1 font-semibold text-stone-800">{t.subject}</p>}
                      <p className="mt-1 whitespace-pre-wrap text-stone-700">{t.message}</p>
                      {t.image_url && (
                        <a
                          href={t.image_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 block overflow-hidden rounded-lg border border-stone-200 bg-white p-1"
                        >
                          <img src={t.image_url} alt="Скриншот обращения" className="max-h-56 rounded object-contain" />
                        </a>
                      )}
                      {t.admin_reply && (
                        <p className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-emerald-900">
                          <strong>Ваш ответ:</strong> {t.admin_reply}
                        </p>
                      )}
                      {t.status === 'open' && (
                        <div className="mt-2 space-y-1.5">
                          <input
                            value={replyDrafts[t.id] || ''}
                            onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                            placeholder="Комментарий/ответ пользователю (необязательно)…"
                            className="input bg-white text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () => superAdminResolveTicket(vkId, t.id, (replyDrafts[t.id] || '').trim()),
                                'Обращение отмечено как решённое'
                              )
                            }
                            className="btn-secondary px-2.5 py-1 text-xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Отметить решённым</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <SuperAdminPromoSection
        vkId={vkId}
        promocodes={data.promocodes}
        openPromos={openSection === 'promos'}
        openManual={openSection === 'manual'}
        onTogglePromos={() => toggleSection('promos')}
        onToggleManual={() => toggleSection('manual')}
        busy={busy}
        run={run}
        onError={onError}
      />

      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('communities')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <Building2 className="h-4 w-4 text-emerald-700" />
            <span>Подключённые площадки ({data.communities.length})</span>
          </span>
          {openSection === 'communities' ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openSection === 'communities' && (
          <div className="space-y-2.5 border-t border-stone-100 p-5">
            {data.communities.map((c) => {
              const meta = groupMeta[c.vk_group_id];
              const isVirtual = c.vk_group_id >= 800000000;
              const title =
                c.vk_group_id === 0
                  ? 'Тестовый стенд (группа 0)'
                  : meta?.name || (isVirtual ? `Клуб №${c.vk_group_id}` : `Сообщество club${c.vk_group_id}`);

              return (
                <div key={c.vk_group_id} className="rounded-xl border border-stone-200 bg-white p-3.5 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {meta?.photo_url ? (
                        <img src={meta.photo_url} alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-800/10 font-ui text-xs font-bold text-emerald-900">
                          {title.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        {c.vk_group_id > 0 && !isVirtual ? (
                          <a
                            href={`${VK_CLUB_BASE}${c.vk_group_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-ui block truncate text-sm font-semibold text-stone-900 hover:underline"
                          >
                            {title} <span className="font-normal text-stone-400">(club{c.vk_group_id})</span>
                          </a>
                        ) : (
                          <span className="font-ui text-sm font-semibold text-stone-900">{title}</span>
                        )}
                        <span className="text-stone-500">
                          {termsFor(c.format).formatName} · {c.access_mode === 'open' ? 'открытый' : 'закрытый'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-medium ${
                        c.effective_plan === 'premium'
                          ? 'bg-amber-100 text-amber-900'
                          : c.effective_plan === 'club'
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {planLabel(c.effective_plan, c.expires_at)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-stone-500">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        {c.approved_members} уч. {c.pending_members > 0 ? `(+${c.pending_members} ждут)` : ''}
                      </span>
                    </span>
                    <span>Выпусков: {c.games_created}</span>
                    {c.chief_admin && (
                      <span>
                        Админ:{' '}
                        <a
                          href={`${VK_PROFILE_BASE}${c.chief_admin.vk_id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-800 hover:underline"
                        >
                          {c.chief_admin.first_name} {c.chief_admin.last_name}
                        </a>
                      </span>
                    )}
                  </div>

                  {c.last_game && (
                    <p className="mt-1.5 rounded-lg bg-stone-50 px-2.5 py-1.5 text-stone-600">
                      Выпуск №{c.last_game.number}: «{c.last_game.theme}» · {PHASE_LABELS[c.last_game.phase]} · работ: {c.last_game.poems_count}
                    </p>
                  )}

                  {c.vk_group_id > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {onInspectGroup && (
                        <button
                          type="button"
                          onClick={() => onInspectGroup(c.vk_group_id)}
                          className="btn-primary px-2.5 py-1 text-xs"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Войти (просмотр)</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void run(() => superAdminGrantPlan(vkId, c.vk_group_id, 'premium', 30), '+30 дней Фестиваль')}
                        disabled={busy}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        +30 дн. Фестиваль
                      </button>
                      <button
                        type="button"
                        onClick={() => void run(() => superAdminGrantPlan(vkId, c.vk_group_id, 'premium', 36500), 'Фестиваль VIP активирован')}
                        disabled={busy}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        Фестиваль VIP
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            confirm(
                              `Удалить площадку «${title}» (${c.vk_group_id}) и все его выпуски, работы и участников с платформы навсегда?`
                            )
                          ) {
                            void run(
                              () => superAdminDeleteCommunity(vkId, c.vk_group_id),
                              `Площадка ${c.vk_group_id} удалена`
                            );
                          }
                        }}
                        disabled={busy}
                        className="btn-danger px-2.5 py-1 text-xs"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Удалить</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('errors')}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <span>Журнал сбоев ({data.errors.length})</span>
          </span>
          {openSection === 'errors' ? (
            <ChevronUp className="h-4 w-4 text-stone-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-stone-400" />
          )}
        </button>

        {openSection === 'errors' && (
          <div className="border-t border-stone-100 p-5">
            {data.errors.length > 0 && (
              <div className="mb-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => void run(() => clearAppErrors(vkId), 'Журнал очищен')}
                  disabled={busy}
                  className="btn-secondary px-3 py-1 text-xs"
                >
                  Очистить журнал
                </button>
              </div>
            )}
            {data.errors.length === 0 ? (
              <p className="font-ui text-xs text-stone-400">Ошибок не зафиксировано.</p>
            ) : (
              <div className="space-y-2">
                {data.errors.map((err) => (
                  <div key={err.id} className="rounded-xl border border-red-100 bg-red-50/40 p-3 text-xs">
                    <div className="flex justify-between text-stone-400">
                      <span>{err.context}</span>
                      <span>{formatMsk(err.created_at)}</span>
                    </div>
                    <p className="mt-1 font-medium text-red-900">{err.message}</p>
                    <p className="mt-0.5 text-stone-500">
                      Площадка: {err.vk_group_id ?? '—'} · Пользователь: {err.vk_id ?? '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
