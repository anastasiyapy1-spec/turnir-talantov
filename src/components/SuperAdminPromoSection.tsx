import { CheckCircle2, ChevronDown, ChevronUp, Crown, Plus, RotateCcw, Ticket, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  superAdminCreatePromocode,
  superAdminDeletePromocode,
  superAdminGrantPlan,
  superAdminResetTrial,
  superAdminSetPromocodeActive,
} from '@/lib/api';
import type { SubscriptionPlan, SuperAdminPromocodeRow } from '@/lib/types';

interface Props {
  vkId: string;
  promocodes: SuperAdminPromocodeRow[];
  openPromos: boolean;
  openManual: boolean;
  onTogglePromos: () => void;
  onToggleManual: () => void;
  busy: boolean;
  run: (fn: () => Promise<unknown>, okText: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function SuperAdminPromoSection({
  vkId,
  promocodes,
  openPromos,
  openManual,
  onTogglePromos,
  onToggleManual,
  busy,
  run,
  onError,
}: Props) {
  const [promoCode, setPromoCode] = useState('');
  const [promoPlan, setPromoPlan] = useState<'club' | 'premium'>('premium');
  const [promoDays, setPromoDays] = useState(30);
  const [promoMaxUses, setPromoMaxUses] = useState(1);

  const [grantGroupId, setGrantGroupId] = useState('');
  const [grantPlan, setGrantPlan] = useState<SubscriptionPlan>('premium');
  const [grantDays, setGrantDays] = useState(30);
  const [resetAdminVkId, setResetAdminVkId] = useState('');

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
      onError('Введите числовой ID площадки');
      return;
    }
    await run(
      () => superAdminGrantPlan(vkId, gid, grantPlan, grantPlan === 'free_trial' ? null : grantDays),
      `Тариф для площадки ${gid} обновлён`
    );
    setGrantGroupId('');
  };

  const handleResetTrial = async () => {
    const clean = resetAdminVkId.trim().replace(/\D/g, '');
    if (!clean) {
      onError('Введите числовой VK ID администратора');
      return;
    }
    await run(() => superAdminResetTrial(vkId, clean), `Пробный период для id${clean} восстановлен`);
    setResetAdminVkId('');
  };
  return (
    <div className="space-y-4">
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={onTogglePromos}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <Ticket className="h-4 w-4 text-amber-600" />
            <span>Промокоды ({promocodes.length})</span>
          </span>
          {openPromos ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openPromos && (
          <div className="space-y-3 border-t border-stone-100 p-5">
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
                  Фестиваль VIP
                </button>
              </div>

              <button type="button" onClick={() => void handleCreatePromo()} disabled={!promoCode.trim() || busy} className="btn-primary w-full text-xs">
                <Plus className="h-3.5 w-3.5" />
                <span>Создать промокод</span>
              </button>
            </div>

            {promocodes.length > 0 && (
              <div className="space-y-2">
                {promocodes.map((p) => {
                  const exhausted = p.used_count >= p.max_uses;
                  const isVip = p.duration_days >= 30000;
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
                          {isVip && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              Фестиваль VIP
                            </span>
                          )}
                        </div>
                        <span className="text-stone-500">
                          {p.plan === 'premium' ? 'Фестиваль' : 'Клубный'} ·{' '}
                          {isVip ? 'VIP без срока' : `${p.duration_days} дн.`} · использован {p.used_count}/{p.max_uses}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void run(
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
        )}
      </div>

      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={onToggleManual}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
        >
          <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <Crown className="h-4 w-4 text-amber-600" />
            <span>Ручное управление подпиской</span>
          </span>
          {openManual ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
        </button>

        {openManual && (
          <div className="border-t border-stone-100 p-5">
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                value={grantGroupId}
                onChange={(e) => setGrantGroupId(e.target.value)}
                placeholder="ID площадки (например, 123456)"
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
            <button type="button" onClick={() => void handleGrant()} disabled={!grantGroupId.trim() || busy} className="btn-primary mt-2.5 w-full text-xs">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Применить тариф</span>
            </button>

            <div className="mt-4 border-t border-stone-100 pt-4">
              <p className="font-ui mb-2 text-xs font-medium text-stone-600">
                Восстановить пробный период (3 выпуска) для администратора
              </p>
              <div className="flex gap-2">
                <input
                  value={resetAdminVkId}
                  onChange={(e) => setResetAdminVkId(e.target.value)}
                  placeholder="VK ID админа (например, 123456789)"
                  className="input flex-1 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void handleResetTrial()}
                  disabled={!resetAdminVkId.trim() || busy}
                  className="btn-secondary shrink-0 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Сбросить триал админу</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
