import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crown,
  Eye,
  MessageCircleQuestion,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  clearAppErrors,
  getSuperAdminDashboard,
  superAdminCreatePromocode,
  superAdminDeleteCommunity,
  superAdminDeletePromocode,
  superAdminGrantPlan,
  superAdminListTickets,
  superAdminResetTrial,
  superAdminResolveTicket,
  superAdminSetPromocodeActive,
  type SupportTicketRow,
} from '@/lib/api';
import { formatMsk, PHASE_LABELS } from '@/lib/phase';
import { termsFor } from '@/lib/terms';
import type { SubscriptionPlan, SuperAdminDashboard } from '@/lib/types';
import { fetchGroupsInfoByIds, type VkAdminGroup } from '@/lib/vk';

const VK_CLUB_BASE = ['https://vk.com', 'club'].join('/');
const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

interface Props {
  vkId: string;
  onInspectGroup?: (targetGroupId: number) => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

function planLabel(plan: SubscriptionPlan, expiresAt: string | null): string {
  if (plan === 'free_trial') return 'Пробный';
  const name = plan === 'premium' ? 'Фестиваль' : 'Клубный';
  if (!expiresAt) return `${name} (бессрочно)`;
  const expYear = new Date(expiresAt).getFullYear();
  if (expYear >= 2090) return `${name} (пожизненный)`;
  return `${name} до ${formatDate(expiresAt)}`;
}

export function SuperAdminPanel({ vkId, onInspectGroup, onError, onSuccess }: Props) {
  const [data, setData] = useState<SuperAdminDashboard | null>(null);
  const [groupMeta, setGroupMeta] = useState<Record<number, VkAdminGroup>>({});
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [promoCode, setPromoCode] = useState('');
  const [promoPlan, setPromoPlan] = useState<'club' | 'premium'>('premium');
  const [promoDays, setPromoDays] = useState(30);
  const [promoMaxUses, setPromoMaxUses] = useState(1);

  const [grantGroupId, setGrantGroupId] = useState('');
  const [grantPlan, setGrantPlan] = useState<SubscriptionPlan>('premium');
  const [grantDays, setGrantDays] = useState(30);
  const [resetAdminVkId, setResetAdminVkId] = useState('');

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
        new Set([
          ...dash.communities.map((c) => c.vk_group_id),
          ...tList.map((t) => t.vk_group_id),
        ].filter((id) => id > 0))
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
  const handleCreatePromo = async () => {
    const clean = promoCode.trim().toUpperCase();
    if (!clean) return;
    await run(
      () => superAdminCreatePromocode(vkId, clean, promoPlan, promoDays, promoMaxUses),
      `Промокод ${clean} создан`
    );
    setPromoCode('');
  };

  const handleGrant = async () => {
    const gid = Number(grantGroupId.replace(/\D/g, ''));
    if (!gid) {
      onError('Введите числовой ID сообщества');
      return;
    }
    await run(
      () => superAdminGrantPlan(vkId, gid, grantPlan, grantPlan === 'free_trial' ? null : grantDays),
      `Тариф для club${gid} обновлён`
    );
    setGrantGroupId('');
  };

  const handleResetTrial = async () => {
    const clean = resetAdminVkId.trim().replace(/\D/g, '');
    if (!clean) {
      onError('Введите числовой VK ID администратора');
      return;
    }
    await run(
      () => superAdminResetTrial(vkId, clean),
      `Пробный период для id${clean} восстановлен`
    );
    setResetAdminVkId('');
  };

  if (loading && !data) {
    return (
      <div className="card p-8 text-center">
        <p className="font-ui text-sm text-stone-500">Загрузка пульта платформы…</p>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            Пульт платформы «Турнир талантов»
          </h2>
          <button onClick={() => void load()} disabled={loading} className="btn-secondary px-3 py-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Обновить
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl bg-stone-50 p-3 text-center">
            <p className="text-2xl font-bold text-stone-900">{data.stats.communities_total}</p>
            <p className="font-ui text-xs text-stone-500">Сообществ</p>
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

      <div className="card p-5">
        <h3 className="font-ui mb-3 flex items-center gap-2 text-base font-semibold text-stone-900">
          <Ticket className="h-4 w-4 text-amber-600" />
          Промокоды
        </h3>

        <div className="space-y-2 rounded-xl bg-stone-50 p-3.5">
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="Код (например, DRUG-VIP)"
              className="input bg-white text-sm"
            />
            <select
              value={promoPlan}
              onChange={(e) => setPromoPlan(e.target.value as 'club' | 'premium')}
              className="input bg-white text-sm"
            >
              <option value="premium">Тариф «Фестиваль» (полный)</option>
              <option value="club">Тариф «Клубный»</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-ui mb-1 block text-xs text-stone-500">Срок (дней)</label>
              <input
                type="number"
                min={1}
                value={promoDays}
                onChange={(e) => setPromoDays(Math.max(1, Number(e.target.value)))}
                className="input bg-white text-sm"
              />
            </div>
            <div>
              <label className="font-ui mb-1 block text-xs text-stone-500">Макс. активаций</label>
              <input
                type="number"
                min={1}
                value={promoMaxUses}
                onChange={(e) => setPromoMaxUses(Math.max(1, Number(e.target.value)))}
                className="input bg-white text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setPromoPlan('premium');
                setPromoDays(30);
              }}
              className="btn-secondary px-2.5 py-1 text-[11px]"
            >
              30 дней
            </button>
            <button
              type="button"
              onClick={() => {
                setPromoPlan('premium');
                setPromoDays(365);
              }}
              className="btn-secondary px-2.5 py-1 text-[11px]"
            >
              1 год
            </button>
            <button
              type="button"
              onClick={() => {
                setPromoPlan('premium');
                setPromoDays(36500);
              }}
              className="btn-secondary border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900"
            >
              Пожизненный (100 лет)
            </button>
          </div>

          <button onClick={handleCreatePromo} disabled={!promoCode.trim() || busy} className="btn-primary w-full text-xs">
            <Plus className="h-3.5 w-3.5" />
            Создать промокод
          </button>
        </div>
        {data.promocodes.length > 0 && (
          <div className="mt-3 space-y-2">
            {data.promocodes.map((p) => {
              const exhausted = p.used_count >= p.max_uses;
              const isLifetime = p.duration_days >= 30000;
              return (
                <div
                  key={p.code}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                    exhausted || !p.is_active ? 'border-stone-200 bg-stone-50/70 opacity-75' : 'border-stone-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-stone-900">{p.code}</span>
                      {exhausted && (
                        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                          Исчерпан
                        </span>
                      )}
                      {isLifetime && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                          Пожизненный
                        </span>
                      )}
                    </div>
                    <span className="text-stone-500">
                      {p.plan === 'premium' ? 'Фестиваль' : 'Клубный'} ·{' '}
                      {isLifetime ? 'бессрочно' : `${p.duration_days} дн.`} · использован {p.used_count}/{p.max_uses}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        run(
                          () => superAdminSetPromocodeActive(vkId, p.code, !p.is_active),
                          p.is_active ? 'Промокод отключён' : 'Промокод включён'
                        )
                      }
                      disabled={busy}
                      className={`rounded-lg px-2.5 py-1 font-medium ${
                        p.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-stone-100 text-stone-500'
                      }`}
                    >
                      {p.is_active ? 'Активен' : 'Выключен'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Удалить промокод ${p.code}?`)) {
                          void run(() => superAdminDeletePromocode(vkId, p.code), `Промокод ${p.code} удалён`);
                        }
                      }}
                      disabled={busy}
                      title="Удалить промокод"
                      className="rounded-lg p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card p-5">
        <h3 className="font-ui mb-3 flex items-center gap-2 text-base font-semibold text-stone-900">
          <Crown className="h-4 w-4 text-amber-600" />
          Ручное управление подпиской сообщества
        </h3>
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            value={grantGroupId}
            onChange={(e) => setGrantGroupId(e.target.value)}
            placeholder="ID группы (например, 123456)"
            className="input text-sm"
          />
          <select
            value={grantPlan}
            onChange={(e) => setGrantPlan(e.target.value as SubscriptionPlan)}
            className="input text-sm"
          >
            <option value="premium">Фестиваль</option>
            <option value="club">Клубный</option>
            <option value="free_trial">Сбросить на Пробный</option>
          </select>
          <input
            type="number"
            min={1}
            value={grantDays}
            disabled={grantPlan === 'free_trial'}
            onChange={(e) => setGrantDays(Math.max(1, Number(e.target.value)))}
            placeholder="Дней"
            className="input text-sm"
          />
        </div>
        <button onClick={handleGrant} disabled={!grantGroupId.trim() || busy} className="btn-primary mt-2.5 w-full text-xs">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Применить тариф
        </button>

        <div className="mt-4 border-t border-stone-100 pt-4">
          <p className="font-ui mb-2 text-xs font-medium text-stone-600">
            Восстановить 1 бесплатный пробный выпуск для администратора
          </p>
          <div className="flex gap-2">
            <input
              value={resetAdminVkId}
              onChange={(e) => setResetAdminVkId(e.target.value)}
              placeholder="VK ID админа (например, 123456789)"
              className="input flex-1 text-sm"
            />
            <button onClick={handleResetTrial} disabled={!resetAdminVkId.trim() || busy} className="btn-secondary shrink-0 text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              Сбросить триал админу
            </button>
          </div>
        </div>
      </div>
      <div className="card p-5">
        <h3 className="font-ui mb-3 flex items-center gap-2 text-base font-semibold text-stone-900">
          <Building2 className="h-4 w-4 text-emerald-700" />
          Подключённые сообщества ({data.communities.length})
        </h3>
        <div className="space-y-2.5">
          {data.communities.map((c) => {
            const meta = groupMeta[c.vk_group_id];
            const title =
              c.vk_group_id === 0
                ? 'Тестовый стенд (группа 0)'
                : meta?.name || `Сообщество club${c.vk_group_id}`;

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
                      {c.vk_group_id > 0 ? (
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
                    {c.approved_members} уч. {c.pending_members > 0 ? `(+${c.pending_members} ждут)` : ''}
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
                        Войти (просмотр)
                      </button>
                    )}
                    <button
                      onClick={() => run(() => superAdminGrantPlan(vkId, c.vk_group_id, 'premium', 30), '+30 дней Фестиваль')}
                      disabled={busy}
                      className="btn-secondary px-2.5 py-1 text-xs"
                    >
                      +30 дн. Фестиваль
                    </button>
                    <button
                      onClick={() => run(() => superAdminGrantPlan(vkId, c.vk_group_id, 'premium', 36500), 'Пожизненный Фестиваль')}
                      disabled={busy}
                      className="btn-secondary px-2.5 py-1 text-xs"
                    >
                      Пожизненный VIP
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          confirm(
                            `Удалить сообщество «${title}» (club${c.vk_group_id}) и все его выпуски, работы и участников с платформы навсегда?`
                          )
                        ) {
                          void run(
                            () => superAdminDeleteCommunity(vkId, c.vk_group_id),
                            `Сообщество club${c.vk_group_id} удалено`
                          );
                        }
                      }}
                      disabled={busy}
                      className="btn-danger px-2.5 py-1 text-xs"
                    >
                      <Trash2 className="h-3 w-3" />
                      Удалить сообщество
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-ui mb-3 flex items-center gap-2 text-base font-semibold text-stone-900">
          <MessageCircleQuestion className="h-4 w-4 text-emerald-700" />
          Обращения в техподдержку ({tickets.filter((t) => t.status === 'open').length} открытых)
        </h3>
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
                    t.status === 'open' ? 'border-emerald-200 bg-emerald-50/40' : 'border-stone-200 bg-stone-50/60 opacity-75'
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
                        <a
                          href={`${VK_CLUB_BASE}${t.vk_group_id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-1.5 text-stone-500 hover:underline"
                        >
                          · {ticketGroupName ? `${ticketGroupName} (club${t.vk_group_id})` : `club${t.vk_group_id}`}
                        </a>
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
                  {t.status === 'open' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run(() => superAdminResolveTicket(vkId, t.id), 'Обращение отмечено как решённое')}
                      className="btn-secondary mt-2 px-2.5 py-1 text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                      Отметить решённым
                    </button>
                  )}
                </div>
              );
            })}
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
                    {t.vk_group_id > 0 && <span className="ml-1.5 text-stone-400">(club{t.vk_group_id})</span>}
                  </div>
                  <span className="text-stone-400">{formatMsk(t.created_at)}</span>
                </div>
                {t.subject && <p className="font-ui mt-1 font-semibold text-stone-800">{t.subject}</p>}
                <p className="mt-1 whitespace-pre-wrap text-stone-700">{t.message}</p>
                {t.status === 'open' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => superAdminResolveTicket(vkId, t.id), 'Обращение отмечено как решённое')}
                    className="btn-secondary mt-2 px-2.5 py-1 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    Отметить решённым
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            Журнал сбоев ({data.errors.length})
          </h3>
          {data.errors.length > 0 && (
            <button
              onClick={() => run(() => clearAppErrors(vkId), 'Журнал очищен')}
              disabled={busy}
              className="btn-secondary px-3 py-1 text-xs"
            >
              Очистить
            </button>
          )}
        </div>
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
                  Группа: {err.vk_group_id ?? '—'} · Пользователь: {err.vk_id ?? '—'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
