import { ArrowLeftRight, Bell, BellOff, Moon, PlusCircle, RefreshCw, Sun } from 'lucide-react';

interface Props {
  showSwitch: boolean;
  showCreateOwn: boolean;
  showNotifications: boolean;
  notificationsEnabled: boolean;
  notifBusy: boolean;
  loading: boolean;
  theme: 'light' | 'dark';
  groupTitle?: string;
  onSwitch: () => void;
  onCreateOwn: () => void;
  onRefresh: () => void;
  onToggleNotifications: () => void;
  onToggleTheme: () => void;
}

export function AppTopBar({
  showSwitch,
  showCreateOwn,
  showNotifications,
  notificationsEnabled,
  notifBusy,
  loading,
  theme,
  groupTitle,
  onSwitch,
  onCreateOwn,
  onRefresh,
  onToggleNotifications,
  onToggleTheme,
}: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {showSwitch && (
          <button
            type="button"
            onClick={onSwitch}
            title="Переключить конкурс или сообщество"
            className="font-ui inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-sm transition hover:bg-stone-100"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-700" />
            <span>Сменить</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Обновить"
          title="Обновить"
          className="font-ui inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-sm transition hover:bg-stone-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Обновить</span>
        </button>

        {showCreateOwn && (
          <button
            type="button"
            onClick={onCreateOwn}
            title="Запустить собственный конкурс для своего сообщества или класса"
            className="font-ui inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs font-medium text-amber-900 shadow-sm transition hover:bg-amber-100"
          >
            <PlusCircle className="h-3.5 w-3.5 text-amber-700" />
            <span>Создать свой конкурс</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        {showNotifications && (
          <button
            type="button"
            onClick={onToggleNotifications}
            disabled={notifBusy}
            title={`Уведомления сообщества ${groupTitle || ''}`}
            className={`font-ui inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium shadow-sm transition ${
              notificationsEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
            }`}
          >
            {notificationsEnabled ? (
              <span className="inline-flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5 text-emerald-700" />
                <span>Уведомления: Вкл</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <BellOff className="h-3.5 w-3.5 text-stone-400" />
                <span>Уведомления: Выкл</span>
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          className="font-ui inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 shadow-sm transition hover:bg-stone-100"
        >
          {theme === 'dark' ? (
            <span className="inline-flex items-center gap-1.5">
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              <span>Светлая тема</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Moon className="h-3.5 w-3.5 text-stone-500" />
              <span>Тёмная тема</span>
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
