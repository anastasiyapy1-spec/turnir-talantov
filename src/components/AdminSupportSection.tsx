import { ChevronDown, ChevronUp, ImagePlus, LifeBuoy, Loader2, Send, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { submitSupportTicket } from '@/lib/api';
import type { SupportTicketRow } from '@/lib/api';
import { compressImageFile } from '@/lib/themeImage';
import type { CurrentUser } from '@/lib/types';

interface Props {
  user: CurrentUser;
  groupId: number;
  isOpen: boolean;
  onToggle: () => void;
  tickets: SupportTicketRow[];
  onReloadTickets: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

export function AdminSupportSection({
  user,
  groupId,
  isOpen,
  onToggle,
  tickets,
  onReloadTickets,
  onError,
  onSuccess,
}: Props) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [image, setImage] = useState('');
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSend = async () => {
    if (!message.trim() || sending) return;
    setSending(true);
    try {
      await submitSupportTicket(user.vk_id, groupId, subject, message, image);
      setSubject('');
      setMessage('');
      setImage('');
      onReloadTickets();
      onSuccess('Обращение отправлено в техподдержку платформы');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось отправить обращение');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card overflow-hidden border-stone-200">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-stone-50"
      >
        <span className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
          <LifeBuoy className="h-4 w-4 text-emerald-700" />
          <span>Обратиться в техподдержку платформы</span>
        </span>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-stone-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-stone-400" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-3 border-t border-stone-100 p-5">
          <p className="font-ui text-xs text-stone-500">
            Задайте вопрос разработчику платформы «Турнир талантов» или сообщите о пожелании.
          </p>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Тема обращения (необязательно)"
            maxLength={120}
            className="input text-xs"
          />
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Опишите ваш вопрос или предложение…"
            rows={3}
            maxLength={1500}
            className="input resize-y text-xs"
          />

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const file = e.target.files?.item(0);
              if (!file) return;
              try {
                const compressed = await compressImageFile(file, 900, 0.8);
                setImage(compressed);
              } catch {
                onError('Не удалось прикрепить скриншот');
              } finally {
                if (fileRef.current) fileRef.current.value = '';
              }
            }}
            className="hidden"
          />

          {!image ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="btn-secondary w-full justify-center text-xs"
            >
              <ImagePlus className="h-4 w-4 text-emerald-700" />
              <span>Прикрепить скриншот (необязательно)</span>
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
              <img src={image} alt="Скриншот" className="mx-auto max-h-48 rounded-lg object-contain" />
              <button
                type="button"
                onClick={() => setImage('')}
                className="btn-danger w-full justify-center py-1 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Убрать скриншот</span>
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={sending || !message.trim()}
            onClick={() => void handleSend()}
            className="btn-primary w-full text-xs"
          >
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>Отправить в техподдержку</span>
          </button>

          {tickets.length > 0 && (
            <div className="space-y-2 border-t border-stone-100 pt-3">
              <p className="font-ui text-xs font-semibold text-stone-700">Мои обращения ({tickets.length})</p>
              {tickets.map((t) => (
                <div key={t.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-ui font-semibold text-stone-800">{t.subject || 'Обращение в поддержку'}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        t.status === 'resolved' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {t.status === 'resolved' ? 'Выполнено' : 'На рассмотрении'}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-stone-600">{t.message}</p>
                  {t.admin_reply && (
                    <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-emerald-950">
                      <span className="font-ui font-semibold">Ответ техподдержки:</span> {t.admin_reply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
