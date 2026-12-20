import { ArrowRight, Clock, Loader2, Trash2, UserCheck } from 'lucide-react';
import type { CommunityCatalogItem } from '@/lib/api';
import { formatMsk, phaseOfGame } from '@/lib/phase';
import { termsFor } from '@/lib/terms';
import { parseGameTheme } from '@/lib/themeImage';
import type { VkAdminGroup } from '@/lib/vk';

const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

function describeGameStatus(lastGame: CommunityCatalogItem['last_game']): { label: string; tone: 'green' | 'amber' | 'stone' } {
  if (!lastGame) {
    return { label: 'Ожидает старта выпуска', tone: 'stone' };
  }
  const phase = phaseOfGame(
    {
      id: '',
      number: lastGame.number,
      theme: lastGame.theme,
      format: 'poetry',
      submission_deadline: lastGame.submission_deadline,
      voting_deadline: lastGame.voting_deadline,
      allow_disable_reviews: false,
      max_poems_per_author: 3,
    },
    Date.now()
  );
  if (phase === 'submission') {
    return { label: `Приём работ до ${formatMsk(lastGame.submission_deadline)}`, tone: 'green' };
  }
  if (phase === 'voting') {
    return { label: `Голосование до ${formatMsk(lastGame.voting_deadline)}`, tone: 'amber' };
  }
  return { label: `Итоги подведены ${formatMsk(lastGame.voting_deadline)}`, tone: 'stone' };
}

interface Props {
  item: CommunityCatalogItem;
  meta?: VkAdminGroup;
  savedName?: string;
  asAdmin: boolean;
  showLeave?: boolean;
  actionLabel: string;
  isOpening: boolean;
  isLeaving: boolean;
  onOpen: (groupId: number, asAdmin: boolean, title: string) => void;
  onLeave: (groupId: number) => void;
}

export function ContestCatalogCard({
  item,
  meta,
  savedName,
  asAdmin,
  showLeave,
  actionLabel,
  isOpening,
  isLeaving,
  onOpen,
  onLeave,
}: Props) {
  const isVirtual = item.vk_group_id >= 800000000;
  const title =
    meta?.name ||
    savedName ||
    (isVirtual ? `Клуб / группа №${item.vk_group_id}` : `Сообщество club${item.vk_group_id}`);
  const terms = termsFor(item.format);
  const parsedTheme = item.last_game ? parseGameTheme(item.last_game.theme).title : null;
  const statusInfo = describeGameStatus(item.last_game);
  const orgName = item.organizer
    ? [item.organizer.first_name, item.organizer.last_name].filter(Boolean).join(' ') || `id${item.organizer.vk_id}`
    : null;

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {meta?.photo_url ? (
            <img src={meta.photo_url} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-800/10 font-ui text-sm font-bold text-emerald-900">
              {title.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-ui truncate text-sm font-semibold text-stone-900">{title}</p>
            <p className="font-ui text-[11px] text-stone-500">
              {isVirtual ? 'Клуб без группы ВК' : 'Сообщество ВК'} · {terms.formatLabel}
            </p>
          </div>
        </div>

        {showLeave && (
          <button
            type="button"
            onClick={() => onLeave(item.vk_group_id)}
            disabled={isLeaving}
            title="Выйти из списка конкурса (работы сохранятся)"
            className="rounded-lg p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          >
            {isLeaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        )}
      </div>

      <div className="mt-2.5 space-y-1 border-t border-stone-100 pt-2.5 text-xs">
        {parsedTheme && item.last_game && (
          <p className="font-ui font-medium text-stone-800">
            Выпуск №{item.last_game.number}: «{parsedTheme}»
          </p>
        )}

        <p
          className={`font-ui flex items-center gap-1.5 text-[11px] font-medium ${
            statusInfo.tone === 'green'
              ? 'text-emerald-700'
              : statusInfo.tone === 'amber'
                ? 'text-amber-700'
                : 'text-stone-500'
          }`}
        >
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>{statusInfo.label}</span>
        </p>

        {orgName && item.organizer && (
          <p className="font-ui flex items-center gap-1.5 text-[11px] text-stone-500">
            <UserCheck className="h-3.5 w-3.5 shrink-0 text-stone-400" />
            <span>Организатор:</span>
            <a
              href={`${VK_PROFILE_BASE}${item.organizer.vk_id}`}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-emerald-800 underline-offset-2 hover:underline"
            >
              {orgName}
            </a>
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpen(item.vk_group_id, asAdmin, title)}
        disabled={isOpening}
        className="btn-primary mt-3 flex w-full items-center justify-center gap-1.5 py-2 text-xs"
      >
        {isOpening ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span>{actionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        )}
      </button>
    </div>
  );
}

