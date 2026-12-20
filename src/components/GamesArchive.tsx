import { ChevronDown, ChevronUp, History } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ArchiveGameActions } from '@/components/ArchiveGameActions';
import { PoemCard } from '@/components/PoemCard';
import { WinnersBlock } from '@/components/WinnersBlock';
import { deleteGame, listGamesArchive } from '@/lib/api';
import { placeByPoemId } from '@/lib/phase';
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

  const sendVia = async (text: string, asWallPost = false) => {
    setSending(true);
    try {
      const baseApp = ['https://vk.ru', 'app54945253'].join('/');
      const gameLink = groupId > 0 ? \${baseApp}#group=${groupId}` : baseApp;`
      const result = await sendText(text, { asWallPost, link: gameLink });
      if (result === 'copied') onError('Текст готов к отправке и скопирован в буфер обмена');
    } catch {
      onError('Не удалось подготовить отправку');
    } finally {
      setSending(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    setSending(true);
    try {
      await navigator.clipboard.writeText(text);
      onError('Текст скопирован в буфер обмена');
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
              type="button"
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
                  <ArchiveGameActions
                    game={cleanGame}
                    groupId={groupId}
                    groupTitle={groupTitle}
                    sending={sending}
                    deleting={deletingId === g.id}
                    onSend={(t, wall) => void sendVia(t, wall)}
                    onCopy={(t) => void copyToClipboard(t)}
                    onDelete={() => void handleDeleteGame(g.id, g.number)}
                  />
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
