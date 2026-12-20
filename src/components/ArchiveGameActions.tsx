import { BookCopy, ClipboardCheck, Send, Trash2 } from 'lucide-react';
import { formatMsk } from '@/lib/phase';
import { buildAnthologyText, buildResultsListText, buildResultsText } from '@/lib/texts';
import type { ArchiveGame } from '@/lib/types';

interface Props {
  game: ArchiveGame;
  groupId?: number;
  groupTitle?: string;
  sending: boolean;
  deleting: boolean;
  onSend: (text: string, asWallPost?: boolean) => void;
  onCopy: (text: string) => void;
  onDelete: () => void;
}

export function ArchiveGameActions({
  game,
  groupId,
  groupTitle,
  sending,
  deleting,
  onSend,
  onCopy,
  onDelete,
}: Props) {
  const hasPoems = game.poems.length > 0;
  const ctx = { communityName: groupTitle, groupId };

  return (
    <div className="px-4 pt-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onSend(buildResultsText(game, game.poems, ctx), true)}
            disabled={sending || !hasPoems}
            className="btn-secondary flex-1 text-xs"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Опубликовать пост</span>
          </button>
          <button
            type="button"
            onClick={() => onCopy(buildResultsText(game, game.poems, ctx))}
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
            type="button"
            onClick={() => onSend(buildResultsListText(game, game.poems, ctx), false)}
            disabled={sending || !hasPoems}
            className="btn-secondary flex-1 text-xs"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Отправить итоги</span>
          </button>
          <button
            type="button"
            onClick={() => onCopy(buildResultsListText(game, game.poems, ctx))}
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
            type="button"
            onClick={() => onSend(buildAnthologyText(game, game.poems, ctx), false)}
            disabled={sending || !hasPoems}
            className="btn-secondary flex-1 text-xs"
          >
            <BookCopy className="h-3.5 w-3.5" />
            <span>Отправить сборник</span>
          </button>
          <button
            type="button"
            onClick={() => onCopy(buildAnthologyText(game, game.poems, ctx))}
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
          onClick={onDelete}
          disabled={deleting}
          className="btn-danger justify-center text-xs"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{deleting ? 'Удаляем…' : 'Удалить выпуск из архива'}</span>
        </button>
      </div>

      <p className="font-ui mt-2 text-xs text-stone-500">
        Завершён {formatMsk(game.voting_deadline)} · работ: {game.poems.length}
      </p>
    </div>
  );
}
