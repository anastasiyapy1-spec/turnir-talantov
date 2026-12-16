import { Settings2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { saveCommunitySettings } from '../lib/api';
import { FORMAT_OPTIONS } from '../lib/terms';
import type { AccessMode, ContestFormat, CurrentUser } from '../lib/types';

interface Props {
  user: CurrentUser;
  groupId: number;
  initialFormat?: ContestFormat;
  initialAccessMode?: AccessMode;
  initialChatUrl?: string;
  onCompleted: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

export function WelcomeSetup({
  user,
  groupId,
  initialFormat = 'poetry',
  initialAccessMode = 'closed',
  initialChatUrl = '',
  onCompleted,
  onError,
  onSuccess,
}: Props) {
  const normalizedInitial: ContestFormat = initialFormat === 'creative' ? 'creative' : 'poetry';
  const [format, setFormat] = useState<ContestFormat>(normalizedInitial);
  const [accessMode, setAccessMode] = useState<AccessMode>(initialAccessMode);
  const [chatUrl, setChatUrl] = useState(initialChatUrl);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveCommunitySettings(user.vk_id, groupId, format, accessMode, chatUrl.trim());
      onSuccess('Настройки сохранены — можно запускать первый выпуск');
      onCompleted();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card border-amber-200 p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100">
          <Sparkles className="h-5 w-5 text-amber-700" />
        </div>
        <div>
          <h2 className="text-lg font-semibold leading-tight text-stone-900">Добро пожаловать в «Турнир талантов»!</h2>
          <p className="font-ui text-xs text-stone-500">Выберите формат конкурса и режим доступа, чтобы запустить первый выпуск</p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <p className="font-ui mb-2 flex items-center gap-1.5 text-sm font-medium text-stone-700">
            <Settings2 className="h-4 w-4 text-stone-400" />
            Формат конкурса
          </p>
          <div className="grid gap-2">
            {FORMAT_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                  format === opt.value
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                }`}
              >
                <input
                  type="radio"
                  name="format"
                  checked={format === opt.value}
                  onChange={() => setFormat(opt.value)}
                  className="mt-0.5 h-4 w-4 accent-emerald-800"
                />
                <span>
                  <span className="font-medium">{opt.label}</span>
                  <span className="mt-0.5 block text-xs text-stone-500">{opt.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <p className="font-ui mb-2 text-sm font-medium text-stone-700">Режим доступа</p>
          <div className="grid gap-2">
            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                accessMode === 'open' ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
              }`}
            >
              <input
                type="radio"
                name="access"
                checked={accessMode === 'open'}
                onChange={() => setAccessMode('open')}
                className="mt-0.5 h-4 w-4 accent-emerald-800"
              />
              <span>
                <span className="font-medium">Открытый конкурс (для всех)</span>
                <span className="mt-0.5 block text-xs text-stone-500">
                  Любой пользователь ВК, открывший приложение из группы, участвует и голосует сразу, без одобрения.
                </span>
              </span>
            </label>
            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                accessMode === 'closed' ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
              }`}
            >
              <input
                type="radio"
                name="access"
                checked={accessMode === 'closed'}
                onChange={() => setAccessMode('closed')}
                className="mt-0.5 h-4 w-4 accent-emerald-800"
              />
              <span>
                <span className="font-medium">Закрытый клуб (по списку ID)</span>
                <span className="mt-0.5 block text-xs text-stone-500">
                  Участвовать и голосовать могут только пользователи, одобренные администратором по VK ID.
                </span>
              </span>
            </label>
          </div>
        </div>

        <div>
          <label className="font-ui mb-1.5 block text-sm font-medium text-stone-700" htmlFor="welcome-chat">
            Ссылка на сообщество или чат (необязательно)
          </label>
          <input
            id="welcome-chat"
            value={chatUrl}
            onChange={(e) => setChatUrl(e.target.value)}
            placeholder="https://vk.ru"
            className="input"
          />
          <p className="mt-1 text-xs text-stone-400">Покажется кнопкой в шапке приложения.</p>
        </div>

        <button onClick={handleSave} disabled={saving} className="btn-primary w-full">
          {saving ? 'Сохраняем…' : 'Сохранить и продолжить'}
        </button>
      </div>
    </div>
  );
}
