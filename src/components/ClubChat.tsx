import { Loader2, MessageSquare, Pin, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  deleteClubMessage,
  listClubMessages,
  sendClubMessage,
  togglePinClubMessage,
  type ClubMessageRow,
} from '@/lib/api';
import { formatMsk } from '@/lib/phase';
import type { CurrentUser } from '@/lib/types';

interface Props {
  groupId: number;
  groupTitle?: string;
  user: CurrentUser;
  isAdmin: boolean;
  onError: (msg: string) => void;
}

export function ClubChat({ groupId, groupTitle, user, isAdmin, onError }: Props) {
  const [messages, setMessages] = useState<ClubMessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const loadMessages = useCallback(async () => {
    try {
      const list = await listClubMessages(groupId);
      setMessages(list);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки чата');
    } finally {
      setLoading(false);
    }
  }, [groupId, onError]);

  useEffect(() => {
    void loadMessages();
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadMessages();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadMessages]);

  const handleSend = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await sendClubMessage(groupId, user.vk_id, body);
      setText('');
      await loadMessages();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось отправить сообщение');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-ui text-base font-semibold text-stone-900">
              Клуб площадки {groupTitle ? `«${groupTitle}»` : ''}
            </h2>
            <p className="font-ui text-xs text-stone-500">
              Живое общение участников, обсуждение работ и важные анонсы организатора
            </p>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Напишите сообщение в клуб или поддержите участников…"
            maxLength={1000}
            className="input flex-1 text-sm"
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSend();
            }}
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!text.trim() || sending}
            className="btn-primary shrink-0 px-4"
            aria-label="Отправить"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card p-8 text-center">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-emerald-600" />
          <p className="font-ui mt-2 text-xs text-stone-500">Загружаем ленту клуба…</p>
        </div>
      ) : messages.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-ui text-sm font-medium text-stone-700">В клубе пока тихо</p>
          <p className="font-ui mt-1 text-xs text-stone-500">
            Напишите первое сообщение сверху — поприветствуйте участников или поделитесь идеей!
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((m) => {
            const authorName = m.author
              ? [m.author.first_name, m.author.last_name].filter(Boolean).join(' ')
              : `Участник id${m.vk_id}`;
            return (
              <div
                key={m.id}
                className={`card p-4 ${m.is_pinned ? 'border-amber-400/60 bg-amber-50/40' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {m.author?.photo_url ? (
                      <img src={m.author.photo_url} alt="" className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 font-ui text-xs font-bold text-white">
                        {authorName.charAt(0)}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-ui text-xs font-semibold text-stone-900">{authorName}</span>
                        {m.is_pinned && (
                          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-ui text-[10px] font-semibold text-amber-600">
                            Закреплено
                          </span>
                        )}
                      </div>
                      <span className="font-ui text-[11px] text-stone-400">{formatMsk(m.created_at)}</span>
                    </div>
                  </div>

                  {(isAdmin || m.vk_id === user.vk_id) && (
                    <div className="flex items-center gap-1">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await togglePinClubMessage(m.id, !m.is_pinned);
                              await loadMessages();
                            } catch (err) {
                              onError(err instanceof Error ? err.message : 'Ошибка');
                            }
                          }}
                          title={m.is_pinned ? 'Открепить' : 'Закрепить'}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-amber-600"
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteClubMessage(m.id);
                            await loadMessages();
                          } catch (err) {
                            onError(err instanceof Error ? err.message : 'Ошибка удаления');
                          }
                        }}
                        title="Удалить"
                        className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-stone-800">{m.body}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
