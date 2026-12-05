import { BadgeCheck, CalendarClock, CreditCard, Crown, Gift, Loader2, PartyPopper, Sparkles, Ticket, X } from 'lucide-react';
import { useState } from 'react';
import { activateTestSubscription, applyPromocode } from '@/lib/api';
import type { SubscriptionState } from '@/lib/api';
import type { CurrentUser } from '@/lib/types';

interface Props {
  user: CurrentUser;
  groupId: number;
  isTestGroup: boolean;
  subscription: SubscriptionState | null;
  onRefresh: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

type PaymentMethod = 'vk_pay' | 'card' | 'sbp';

const PLANS = [
  {
    key: 'free_trial' as const,
    name: 'Старт (Пробный)',
    price: '0 ₽',
    period: '',
    description: '1 полноценный выпуск для знакомства с сервисом',
    features: ['Один полный выпуск конкурса', 'Анонимное голосование', 'Призовые рамки и архив'],
    accent: 'border-stone-200 bg-white',
  },
  {
    key: 'club' as const,
    name: 'Клубный',
    price: '490 ₽',
    period: '/ мес.',
    description: 'Для регулярных конкурсов в сообществе',
    features: ['Безлимит выпусков и участников', 'Честное анонимное голосование', 'Призовые рамки 1–3 места', 'Архив и сборники авторов'],
    accent: 'border-emerald-500 bg-gradient-to-b from-emerald-50 to-white ring-1 ring-emerald-200',
    popular: true,
  },
  {
    key: 'premium' as const,
    name: 'Фестиваль',
    price: '1 290 ₽',
    period: '/ мес.',
    description: 'Максимум для больших фестивалей',
    features: ['Всё из тарифа «Клубный»', 'Своя обложка и название конкурса', 'Приоритетная поддержка'],
    accent: 'border-amber-400 bg-gradient-to-b from-amber-50 to-white ring-1 ring-amber-200',
  },
];

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  vk_pay: 'VK Pay',
  card: 'Банковская карта',
  sbp: 'СБП',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

export function SubscriptionBlock({ user, groupId, isTestGroup, subscription, onRefresh, onError, onSuccess }: Props) {
  const [checkoutPlan, setCheckoutPlan] = useState<'club' | 'premium' | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>('vk_pay');
  const [promo, setPromo] = useState('');
  const [busy, setBusy] = useState(false);

  const statusLine = (() => {
    if (!subscription) return 'Загрузка…';
    if (subscription.is_paid_active) {
      const planName = subscription.plan === 'premium' ? 'Фестиваль' : 'Клубный';
      return `Тариф ${planName} — активен до ${subscription.expires_at ? formatDate(subscription.expires_at) : '—'}`;
    }
    if ((subscription.games_created ?? 0) < 1) return 'Пробный период: 1 бесплатная игра';
    return 'Пробный период использован — оформите подписку, чтобы создавать новые выпуски';
  })();

  const handleCheckout = async () => {
    if (!checkoutPlan || busy) return;
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      onSuccess(`Заявка на тариф «${checkoutPlan === 'premium' ? 'Фестиваль' : 'Клубный'}» принята (${PAYMENT_LABELS[payment]}). Подписка активируется после подтверждения оплаты.`);
      setCheckoutPlan(null);
      onRefresh();
    } catch {
      onError('Не удалось оформить подписку');
    } finally {
      setBusy(false);
    }
  };

  const handlePromo = async () => {
    if (!promo.trim() || busy) return;
    setBusy(true);
    try {
      const res = await applyPromocode(user.vk_id, groupId, promo.trim());
      onSuccess(`Промокод принят: тариф ${res.plan === 'premium' ? 'Фестиваль' : 'Клубный'} активирован`);
      setPromo('');
      setCheckoutPlan(null);
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка промокода');
    } finally {
      setBusy(false);
    }
  };

  const handleTestActivate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await activateTestSubscription(user.vk_id, groupId);
      onSuccess('Тестовая подписка «Фестиваль» активирована на 30 дней');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка активации');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
      <h3 className="font-ui mb-1 flex items-center gap-2 text-base font-semibold text-stone-900">
        <Crown className="h-4 w-4 text-amber-600" />
        Тариф и подписка сообщества
      </h3>
      <p className="font-ui mb-4 inline-flex items-center gap-1.5 rounded-full bg-stone-50 px-3 py-1 text-xs font-medium text-stone-600">
        <CalendarClock className="h-3.5 w-3.5 text-stone-400" />
        {statusLine}
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        {PLANS.map((plan) => {
          const current = subscription?.plan === plan.key;
          const active = subscription?.is_paid_active && current;
          return (
            <div
              key={plan.key}
              className={`relative flex flex-col rounded-2xl border p-4 ${plan.accent} ${current ? 'outline outline-2 outline-offset-2 outline-emerald-500' : ''}`}
            >
              {plan.popular && (
                <span className="font-ui absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  Популярный
                </span>
              )}
              {active && (
                <span className="font-ui absolute -top-2.5 right-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-300">
                  <BadgeCheck className="h-3 w-3" />
                  Активен
                </span>
              )}
              <p className="font-ui text-sm font-semibold text-stone-900">{plan.name}</p>
              <p className="mt-1">
                <span className="text-xl font-bold text-stone-900">{plan.price}</span>
                <span className="font-ui text-xs text-stone-500">{plan.period}</span>
              </p>
              <p className="font-ui mt-1 text-xs text-stone-500">{plan.description}</p>
              <ul className="mt-3 flex-1 space-y-1.5">
                {plan.features.map((f) => (
                  <li key={f} className="font-ui flex items-start gap-1.5 text-xs leading-relaxed text-stone-700">
                    <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                    {f}
                  </li>
                ))}
              </ul>
              {plan.key !== 'free_trial' && (
                <button
                  onClick={() => setCheckoutPlan(plan.key)}
                  disabled={active}
                  className={`btn-primary mt-3 w-full text-xs ${active ? 'opacity-50' : ''}`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  {active ? 'Активен' : 'Оформить подписку'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {isTestGroup && (
        <div className="mt-4 rounded-xl bg-sky-50 px-4 py-3">
          <p className="font-ui mb-2 flex items-center gap-1.5 text-xs font-medium text-sky-900">
            <Gift className="h-3.5 w-3.5" />
            Тестовый режим (группа 0)
          </p>
          <button onClick={handleTestActivate} disabled={busy} className="btn-secondary text-xs">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PartyPopper className="h-3.5 w-3.5" />}
            Активировать тестовую подписку на 30 дней
          </button>
        </div>
      )}

      {checkoutPlan && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-4 sm:items-center" onClick={() => !busy && setCheckoutPlan(null)}>
          <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold text-stone-900">Оформление подписки</h3>
                <p className="font-ui text-xs text-stone-500">
                  Тариф {checkoutPlan === 'premium' ? '«Фестиваль» — 1 290 ₽/мес' : '«Клубный» — 490 ₽/мес'} · сообщество {groupId === 0 ? 'тестовое' : `VK ${groupId}`}
                </p>
              </div>
              <button onClick={() => setCheckoutPlan(null)} disabled={busy} className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100" aria-label="Закрыть">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4">
              <p className="font-ui mb-2 text-sm font-medium text-stone-700">Способ оплаты</p>
              <div className="grid gap-2">
                {(['vk_pay', 'card', 'sbp'] as PaymentMethod[]).map((m) => (
                  <label
                    key={m}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      payment === m ? 'border-emerald-500 bg-emerald-50 font-medium text-emerald-900' : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <input type="radio" name="payment" checked={payment === m} onChange={() => setPayment(m)} className="h-4 w-4 accent-emerald-800" />
                    {PAYMENT_LABELS[m]}
                  </label>
                ))}
              </div>
            </div>

            <div className="mb-4">
              <label className="font-ui mb-1.5 block text-sm font-medium text-stone-700" htmlFor="promo-code">
                Промокод активации (если есть)
              </label>
              <div className="flex gap-2">
                <input
                  id="promo-code"
                  value={promo}
                  onChange={(e) => setPromo(e.target.value.toUpperCase())}
                  placeholder="Например, TALENT30"
                  className="input flex-1"
                />
                <button onClick={handlePromo} disabled={!promo.trim() || busy} className="btn-secondary shrink-0 px-3" aria-label="Применить промокод">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ticket className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button onClick={handleCheckout} disabled={busy} className="btn-primary w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              Оплатить {checkoutPlan === 'premium' ? '1 290 ₽' : '490 ₽'}
            </button>
            <p className="mt-3 text-center text-xs text-stone-400">
              Демонстрационное оформление: подключение реальных платежей ВКонтакте — следующий шаг.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export type { SubscriptionState };
