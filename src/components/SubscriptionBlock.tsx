import { BadgeCheck, CalendarClock, ChevronDown, ChevronUp, CreditCard, Crown, Gift, Loader2, PartyPopper, Sparkles, Ticket, X } from 'lucide-react';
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
type BillingCycle = 'month' | 'year';

const PAYMENT_METHODS: PaymentMethod[] = ['vk_pay', 'card', 'sbp'];

const PLANS = [
  {
    key: 'free_trial' as const,
    name: 'Старт (Пробный)',
    monthPrice: 0,
    yearPrice: 0,
    description: '3 полноценных выпуска по опциям «Фестиваля» бесплатно',
    features: [
      '3 бесплатных конкурса со всеми функциями «Фестиваля»',
      'Бонус: +1 выпуск в подарок, если наберёте от 15 участников',
      'Именные дипломы, «Мой сборник» и «Архив» включены',
      'Гибкая настройка сроков приёма и голосования',
    ],
    accent: 'border-stone-200 bg-white',
  },
  {
    key: 'club' as const,
    name: 'Клубный',
    monthPrice: 190,
    yearPrice: 1824,
    description: 'Для регулярных конкурсов в сообществе',
    features: [
      'Безлимитное количество конкурсов',
      'До 30 участников в сообществе',
      'Анонимное голосование и рецензии',
      'Без разделов «Мой сборник» и «Архив»',
    ],
    accent: 'border-emerald-500 bg-gradient-to-b from-emerald-50 to-white ring-1 ring-emerald-200',
    popular: true,
  },
  {
    key: 'premium' as const,
    name: 'Фестиваль',
    monthPrice: 490,
    yearPrice: 4704,
    description: 'Полный безлимит и гибкие настройки',
    features: [
      'Безлимит конкурсов и участников',
      'Открыты «Мой сборник» (PDF) и «Архив»',
      'Именные дипломы для всех участников и призёров',
      'Выбор лимита работ на автора (1, 2, 3 или 5)',
    ],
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
  const [expanded, setExpanded] = useState(false);
  const [billing, setBilling] = useState<BillingCycle>('month');
  const [checkoutPlan, setCheckoutPlan] = useState<'club' | 'premium' | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>('vk_pay');
  const [promo, setPromo] = useState('');
  const [busy, setBusy] = useState(false);

  const statusLine = (() => {
    if (!subscription) return 'Загрузка…';
    if (subscription.is_paid_active) {
      const expYear = subscription.expires_at ? new Date(subscription.expires_at).getFullYear() : 0;
      if (subscription.plan === 'premium' && (!subscription.expires_at || expYear >= 2090)) {
        return 'Тариф «Фестиваль VIP» — активен без ограничений';
      }
      const planName = subscription.plan === 'premium' ? 'Фестиваль' : 'Клубный';
      return `Тариф «${planName}» — активен до ${subscription.expires_at ? formatDate(subscription.expires_at) : '—'}`;
    }
    if (subscription.can_create_game) {
      return `Пробный период: доступно 3 выпуска «Фестиваля» (создано: ${subscription.games_created})`;
    }
    return 'Пробный период завершён — оформите подписку, чтобы создавать новые выпуски';
  })();

  const selectedPlanObj = PLANS.find((p) => p.key === checkoutPlan);
  const checkoutPrice = selectedPlanObj
    ? billing === 'year'
      ? selectedPlanObj.yearPrice
      : selectedPlanObj.monthPrice
    : 0;

  const handleCheckout = async () => {
    if (!checkoutPlan || busy) return;
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 800));
      onSuccess(
        `Заявка на тариф «${checkoutPlan === 'premium' ? 'Фестиваль' : 'Клубный'}» (${billing === 'year' ? 'год' : 'месяц'}, ${checkoutPrice} ₽) принята (${PAYMENT_LABELS[payment]}). Подписка активируется после подтверждения оплаты.`
      );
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
      const expYear = new Date(res.expires_at).getFullYear();
      const label =
        res.plan === 'premium' && expYear >= 2090
          ? 'Тариф «Фестиваль VIP» активирован!'
          : `Тариф «${res.plan === 'premium' ? 'Фестиваль' : 'Клубный'}» активирован до ${formatDate(res.expires_at)}`;
      onSuccess(`Промокод принят: ${label}`);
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
      await activateTestSubscription(user.vk_id, groupId, 'premium', 30);
      onSuccess('Тестовая подписка «Фестиваль» активирована на 30 дней');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка активации');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-amber-50/40"
      >
        <div className="min-w-0">
          <h3 className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
            <Crown className="h-4 w-4 shrink-0 text-amber-600" />
            <span>Тариф и подписка сообщества</span>
          </h3>
          <p className="font-ui mt-0.5 truncate text-xs text-stone-500">{statusLine}</p>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-stone-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-stone-400" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-stone-100 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-ui inline-flex items-center gap-1.5 rounded-full bg-stone-50 px-3 py-1 text-xs font-medium text-stone-600">
              <CalendarClock className="h-3.5 w-3.5 text-stone-400" />
              <span>{statusLine}</span>
            </p>

            <div className="font-ui inline-flex rounded-xl bg-stone-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => setBilling('month')}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  billing === 'month' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
                }`}
              >
                Месяц
              </button>
              <button
                type="button"
                onClick={() => setBilling('year')}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  billing === 'year' ? 'bg-emerald-700 text-white shadow-sm' : 'text-stone-500 hover:text-stone-700'
                }`}
              >
                Год (-20%)
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {PLANS.map((plan) => {
              const current = (subscription?.effective_plan ?? subscription?.plan) === plan.key;
              const active = subscription?.is_paid_active && current;
              const displayPrice =
                plan.monthPrice === 0
                  ? '0 ₽'
                  : billing === 'year'
                    ? `${plan.yearPrice.toLocaleString('ru-RU')} ₽`
                    : `${plan.monthPrice} ₽`;
              const displayPeriod = plan.monthPrice === 0 ? '' : billing === 'year' ? '/ год' : '/ мес.';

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
                      <span>Активен</span>
                    </span>
                  )}
                  <p className="font-ui text-sm font-semibold text-stone-900">{plan.name}</p>
                  <p className="mt-1">
                    <span className="text-xl font-bold text-stone-900">{displayPrice}</span>
                    <span className="font-ui text-xs text-stone-500"> {displayPeriod}</span>
                  </p>
                  {plan.monthPrice > 0 && billing === 'year' && (
                    <p className="font-ui text-[11px] font-medium text-emerald-700">
                      {Math.round(plan.yearPrice / 12)} ₽/мес · экономия {(plan.monthPrice * 12 - plan.yearPrice).toLocaleString('ru-RU')} ₽
                    </p>
                  )}
                  <p className="font-ui mt-1 text-xs text-stone-500">{plan.description}</p>
                  <ul className="mt-3 flex-1 space-y-1.5">
                    {plan.features.map((f) => (
                      <li key={f} className="font-ui flex items-start gap-1.5 text-xs leading-relaxed text-stone-700">
                        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  {plan.key !== 'free_trial' && (
                    <button
                      type="button"
                      onClick={() => setCheckoutPlan(plan.key)}
                      disabled={active}
                      className={`btn-primary mt-3 w-full text-xs ${active ? 'opacity-50' : ''}`}
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>{active ? 'Активен' : 'Оформить'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl border border-stone-100 bg-stone-50/70 p-3">
            <label className="font-ui mb-1.5 block text-xs font-medium text-stone-700" htmlFor="promo-inline">
              Есть промокод? Активируйте тариф бесплатно
            </label>
            <div className="flex gap-2">
              <input
                id="promo-inline"
                value={promo}
                onChange={(e) => setPromo(e.target.value.toUpperCase())}
                placeholder="Например, TALENT30"
                className="input flex-1 bg-white text-sm"
              />
              <button type="button" onClick={() => void handlePromo()} disabled={!promo.trim() || busy} className="btn-secondary shrink-0 px-3 text-xs">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ticket className="h-3.5 w-3.5" />}
                <span>Применить</span>
              </button>
            </div>
          </div>

          {isTestGroup && (
            <div className="mt-3 rounded-xl bg-sky-50 px-4 py-3">
              <p className="font-ui mb-2 flex items-center gap-1.5 text-xs font-medium text-sky-900">
                <Gift className="h-3.5 w-3.5" />
                <span>Тестовый режим (группа 0)</span>
              </p>
              <button type="button" onClick={() => void handleTestActivate()} disabled={busy} className="btn-secondary text-xs">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PartyPopper className="h-3.5 w-3.5" />}
                <span>Активировать тестовую подписку на 30 дней</span>
              </button>
            </div>
          )}
        </div>
      )}

      {checkoutPlan && selectedPlanObj && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-4 sm:items-center" onClick={() => !busy && setCheckoutPlan(null)}>
          <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold text-stone-900">Оформление подписки</h3>
                <p className="font-ui text-xs text-stone-500">
                  Тариф «{selectedPlanObj.name}» ({billing === 'year' ? '1 год со скидкой 20%' : '1 месяц'}) — {checkoutPrice.toLocaleString('ru-RU')} ₽
                </p>
              </div>
              <button type="button" onClick={() => setCheckoutPlan(null)} disabled={busy} className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100" aria-label="Закрыть">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4">
              <p className="font-ui mb-2 text-sm font-medium text-stone-700">Способ оплаты</p>
              <div className="grid gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <label
                    key={m}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      payment === m ? 'border-emerald-500 bg-emerald-50 font-medium text-emerald-900' : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <input type="radio" name="payment" checked={payment === m} onChange={() => setPayment(m)} className="h-4 w-4 accent-emerald-800" />
                    <span>{PAYMENT_LABELS[m]}</span>
                  </label>
                ))}
              </div>
            </div>

            <button type="button" onClick={() => void handleCheckout()} disabled={busy} className="btn-primary w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              <span>Оплатить {checkoutPrice.toLocaleString('ru-RU')} ₽</span>
            </button>
            <p className="mt-3 text-center text-xs text-stone-400">
              После подключения ЮKassa подписка будет активироваться автоматически сразу после оплаты.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export type { SubscriptionState };
