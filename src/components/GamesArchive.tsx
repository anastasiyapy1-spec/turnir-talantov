import { BookCopy, ChevronDown, ChevronUp, ClipboardCheck, History, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PoemCard } from '@/components/PoemCard';
import { WinnersBlock } from '@/components/WinnersBlock';
import { deleteGame, listGamesArchive } from '@/lib/api';
import { formatMsk, placeByPoemId } from '@/lib/phase';
import { buildAnthologyText, buildResultsListText, buildResultsText } from '@/lib/texts';
import { parseGameTheme } from '@/lib/themeImage';
import { displayName } from '@/lib/types';
import { sendText } from '@/lib/vk';
import type { ArchiveGame, CurrentUser, PersonInfo } from '@/lib/types';

interface Props {
  user: CurrentUser;
  groupId: number;
  groupTitle?: string;
  isAdmin: boolean;
  onOpenAuthor: (author: PersonInfo) => void;
  onError: (message: string) => void;
}

export function GamesArchive({ user, groupId, groupTitle, isAdmin, onOpenAuthor, onError }: Props) {
  const [games, setGames] = useState<ArchiveGame[] | null>(null);
  const [openGameId, setOpenGameId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadArchive = useCallback(async () => {
    try {
      const data = await listGamesArchive(user.vk_id, groupId);
      setGames(data);
      if (data.length > 0 && !openGameId) setOpenGameId(data[0].id);
    } catch (err) {
      setGames([]);
      onError(err instanceof Error ? err.message : 'Ошибка загрузки архива');
    }
  }, [user.vk_id, groupId, onError, openGameId]);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  const handleDeleteGame = async (gameId: string, gameNumber: number) => {
    if (deletingId) return;
    if (!confirm(`Удалить выпуск №${gameNumber} из архива навсегда? Все работы и голоса этого выпуска будут удалены.`)) {
      return;
    }
    setDeletingId(gameId);
    try {
      await deleteGame(user.vk_id, groupId, gameId);
      setGames((prev) => (prev ? prev.filter((item) => item.id !== gameId) : []));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось удалить выпуск');
    } finally {
      setDeletingId(null);
    }
  };

  const sendVia = async (text: string) => {
    setSending(true);
    try {
      const result = await sendText(text);
      if (result === 'copied') {
        onError('Текст готов к отправке и скопирован в буфер обмена');
      }
    } catch {
      onError('Не удалось скопировать в буфер обмена');
    } finally {
      setSending(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    setSending(true);
    try {
      await navigator.clipboard.writeText(text);
      onError('Текст скопирован');
    } catch {
      onError('Не удалось скопировать в буфер обмена');
    } finally {
      setSending(false);
    }
  };

  if (games === null) {
    return (
      <div className="card px-5 py-8 text-center">
        <History className="mx-auto mb-2 h-6 w-6 text-stone-300" />
        <p className="font-ui text-sm text-stone-500">Загрузка архива…</p>
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="card px-5 py-8 text-center">
        <History className="mx-auto mb-2 h-6 w-6 text-stone-300" />
        <p className="font-ui text-sm text-stone-500">Завершённых выпусков пока нет.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {games.map((g) => {
        const isOpen = openGameId === g.id;
        const placeMap = isOpen ? placeByPoemId(g.poems) : new Map<string, number>();
        const hasPoems = g.poems.length > 0;
        const parsed = parseGameTheme(g.theme);
        const cleanGame = { ...g, theme: parsed.title };

        return (
          <div key={g.id} className="card overflow-hidden">
            <button
              onClick={() => setOpenGameId(isOpen ? null : g.id)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-stone-50"
            >
              <span className="font-ui min-w-0 text-sm font-semibold text-stone-900">
                Выпуск №{g.number} — «{parsed.title}»
              </span>
              {isOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-stone-400" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-stone-400" />
              )}
            </button>

            {isOpen && (
              <div className="border-t border-stone-100">
                {parsed.imageUrl && (
                  <div className="px-4 pt-4">
                    <a
                      href={parsed.imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                    >
                      <img src={parsed.imageUrl} alt={parsed.title} className="mx-auto max-h-72 w-full object-contain" />
                    </a>
                  </div>
                )}

                {isAdmin && (
                  <div className="px-4 pt-4">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="flex gap-2">
                        <button
                          onClick={() => sendVia(buildResultsText(cleanGame, g.poems))}
                          disabled={sending || !hasPoems}
                          className="btn-secondary flex-1 text-xs"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Отправить пост
                        </button>
                        <button
                          onClick={() => copyToClipboard(buildResultsText(cleanGame, g.poems))}
                          disabled={sending || !hasPoems}
                          className="btn-secondary shrink-0 px-3"
                          aria-label="Скопировать пост"
                          title="Скопировать пост"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => sendVia(buildResultsListText(cleanGame, g.poems))}
                          disabled={sending || !hasPoems}
                          className="btn-secondary flex-1 text-xs"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Отправить итоги
                        </button>
                        <button
                          onClick={() => copyToClipboard(buildResultsListText(cleanGame, g.poems))}
                          disabled={sending || !hasPoems}
                          className="btn-secondary shrink-0 px-3"
                          aria-label="Скопировать итоги"
                          title="Скопировать итоги"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => sendVia(buildAnthologyText(cleanGame, g.poems))}
                          disabled={sending || !hasPoems}
                          className="btn-secondary flex-1 text-xs"
                        >
                          <BookCopy className="h-3.5 w-3.5" />
                          Отправить сборник
                        </button>
                        <button
                          onClick={() => copyToClipboard(buildAnthologyText(cleanGame, g.poems))}
                          disabled={sending || !hasPoems}
                          className="btn-secondary shrink-0 px-3"
                          aria-label="Скопировать сборник"
                          title="Скопировать сборник"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteGame(g.id, g.number)}
                        disabled={deletingId === g.id}
                        className="btn-danger justify-center text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingId === g.id ? 'Удаляем…' : 'Удалить выпуск из архива'}
                      </button>
                    </div>
                    <p className="font-ui mt-2 text-xs text-stone-500">
                      Завершён {formatMsk(g.voting_deadline)} · работ: {g.poems.length}
                    </p>
                  </div>
                )}

                {hasPoems && (
                  <WinnersBlock
                    poems={g.poems}
                    game={cleanGame}
                    groupTitle={groupTitle}
                    organizerName={isAdmin ? displayName(user) : undefined}
                    onOpenAuthor={onOpenAuthor}
                    onNotify={onError}
                  />
                )}

                <div className="space-y-4 p-4">
                  {g.poems.map((poem) => (
                    <PoemCard
                      key={poem.id}
                      poem={poem}
                      game={{ ...cleanGame, submission_deadline: g.voting_deadline, allow_disable_reviews: false }}
                      groupId={groupId}
                      user={user}
                      reviewBannedByMe={false}
                      place={placeMap.get(poem.id)}
                      onChanged={() => {}}
                      onError={onError}
                      onEdit={() => {}}
                      onOpenAuthor={onOpenAuthor}
                      readOnly
                      reviewsExpanded={false}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
