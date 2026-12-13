import { AlertTriangle, Building2, CheckCircle2, Crown, Plus, RefreshCw, RotateCcw, ShieldCheck, Ticket, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  getSuperAdminDashboard,
  superAdminCreatePromocode,
  superAdminGrantPlan,
  superAdminResetTrial,
  superAdminTogglePromocode,
} from '../lib/api';
import type { SuperAdminDashboard } from '../lib/types';

interface Props {
  vkId: string;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

const PLAN_NAMES: Record<string, string> = {
  free_trial: 'Старт (Пробный)',
  club: 'Клубный',
  premium: 'Фестиваль',
};

const PHASE_NAMES: Record<string, string> = {
  no_game: 'Нет активного выпуска',
  submission: 'Приём работ',
  voting: 'Голосование',
  results: 'Итоги',
};

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

export function SuperAdminPanel({ vkId, onError, onSuccess }: Props) {
  const [data, setData] = useState<SuperAdminDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Генератор промокодов
  const [promoCode, setPromoCode] = useState('');
  const [promoPlan, setPromoPlan] = useState<'club' | 'premium'>('premium');
  const [promoDays, setPromoDays] = useState(30);
  const [promoMaxUses, setPromoMaxUses] = useState(1);

  // Фильтр сообществ
  const [filter, setFilter] = useState<'all' | 'paid' | 'trial' | 'uninitialized'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getSuperAdminDashboard(vkId);
      setData(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки панели платформы');
    } finally {
      setLoading(false);
    }
  }, [vkId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const generateRandomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
    setPromoCode(`${promoPlan === 'premium' ? 'FEST' : 'CLUB'}-${suffix}`);
  };

  const handleCreatePromo = async () => {
    if (!promoCode.trim() || busy) return;
    setBusy(true);
    try {
      await superAdminCreatePromocode(vkId, promoCode.trim(), promoPlan, promoDays, promoMaxUses);
      onSuccess(`Промокод ${promoCode.trim().toUpperCase()} создан`);
      setPromoCode('');
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка создания промокода');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePromo = async (code: string, currentActive: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await superAdminTogglePromocode(vkId, code, !currentActive);
      onSuccess(!currentActive ? `Промокод ${code} включён` : `Промокод ${code} отключён`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantPlan = async (targetGroupId: number, plan: 'club' | 'premium', days: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await superAdminGrantPlan(vkId, targetGroupId, plan, days);
      onSuccess(`Сообществу club${targetGroupId} выдан тариф «${PLAN_NAMES[plan]}» на ${days} дн.`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка выдачи тарифа');
    } finally {
      setBusy(false);
    }
  };

  const handleResetTrial = async (targetVkId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await superAdminResetTrial(vkId, targetVkId);
      onSuccess(`Пробный период для id${targetVkId} сброшен`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка сброса триала');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="card p-8 text-center">
        <p className="font-ui text-sm text-stone-500">Загрузка сводки платформы…</p>
      </div>
    );
  }

  if (!data) return null;

  const communities = Array.isArray(data.communities) ? data.communities : [];
  const promocodes = Array.isArray(data.promocodes) ? data.promocodes : [];
  const errors = Array.isArray(data.errors) ? data.errors : [];
  const stats = data.stats ?? { communities_total: 0, paid_active: 0, games_total: 0, users_total: 0 };

  const filteredCommunities = communities.filter((c) => {
    if (filter === 'paid') return c.effective_plan === 'club' || c.effective_plan === 'premium';
    if (filter === 'trial') return c.effective_plan === 'free_trial';
    if (filter === 'uninitialized') return !c.initialized;
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Заголовок и сводка */}
      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-ui flex items-center gap-2 text-lg font-semibold text-stone-900">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            Пульт управления платформой
          </h2>
          <button onClick={() => void load()} disabled={busy || loading} className="btn-secondary px-3 py-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Обновить
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="font-ui text-xs text-stone-500">Сообществ</p>
            <p className="mt-1 text-xl font-bold text-stone-900">{stats.communities_total}</p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3">
            <p className="font-ui text-xs text-emerald-800">Платных активных</p>
            <p className="mt-1 text-xl font-bold text-emerald-900">{stats.paid_active}</p>
          </div>
          <div className="rounded-xl bg-amber-50 p-3">
            <p className="font-ui text-xs text-amber-800">Всего выпусков</p>
            <p className="mt-1 text-xl font-bold text-amber-900">{stats.games_total}</p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="font-ui text-xs text-stone-500">Пользователей</p>
            <p className="mt-1 text-xl font-bold text-stone-900">{stats.users_total}</p>
          </div>
        </div>
      </div>

      {/* Генератор и список промокодов */}
      <div className="card p-5">
        <h3 className="font-ui mb-3 flex items-center gap-2 text-base font-semibold text-stone-900">
          <Ticket className="h-4 w-4 text-emerald-700" />
          Промокоды
        </h3>

        <div className="mb-4 space-y-3 rounded-xl bg-stone-50 p-3.5">
          <div className="flex gap-2">
            <input
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="Код (например, POET30)"
              className="input flex-1 bg-white text-sm"
            />
            <button type="button" onClick={generateRandomCode} className="btn-secondary shrink-0 px-3 text-xs">
              Сгенерировать
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-ui mb-1 block text-[11px] text-stone-500">Тариф</label>
              <select
                value={promoPlan}
                onChange={(e) => setPromoPlan(e.target.value as 'club' | 'premium')}
                className="input bg-white text-xs"
              >
                <option value="club">Клубный (190 ₽)</option>
                <option value="premium">Фестиваль (490 ₽)</option>
              </select>
            </div>
            <div>
              <label className="font-ui mb-1 block text-[11px] text-stone-500">Срок (дней)</label>
              <select
                value={promoDays}
                onChange={(e) => setPromoDays(Number(e.target.value))}
                className="input bg-white text-xs"
              >
                <option value={7}>7 дней</option>
                <option value={30}>30 дней</option>
                <option value={90}>90 дней</option>
                <option value={365}>365 дней</option>
              </select>
            </div>
            <div>
              <label className="font-ui mb-1 block text-[11px] text-stone-500">Активаций</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={promoMaxUses}
                onChange={(e) => setPromoMaxUses(Math.max(1, Number(e.target.value)))}
                className="input bg-white text-xs"
              />
            </div>
          </div>

          <button onClick={handleCreatePromo} disabled={!promoCode.trim() || busy} className="btn-primary w-full text-xs">
            <Plus className="h-3.5 w-3.5" />
            Создать промокод
          </button>
        </div>

        <div className="space-y-2">
          {promocodes.map((p) => (
            <div key={p.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-100 px-3.5 py-2.5">
              <div>
                <span className="font-mono text-sm font-bold text-stone-900">{p.code}</span>
                <span className="font-ui ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                  {PLAN_NAMES[p.plan]} · {p.duration_days} дн.
                </span>
                <p className="font-ui mt-0.5 text-xs text-stone-500">
                  Использовано: {p.used_count} из {p.max_uses}
                </p>
