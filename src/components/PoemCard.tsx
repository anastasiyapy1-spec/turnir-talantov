import { ChevronDown, ChevronUp, Heart, MessageSquareOff, PenLine, Send, Share2, Shield, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { addReview, deletePoem, deleteReview, toggleLike } from '@/lib/api';
import { buildShareText, formatMsk, medalForPlace, phaseOfGame } from '@/lib/phase';
import { termsFor } from '@/lib/terms';
import { shareResult } from '@/lib/vk';
import type { CurrentUser, Game, PersonInfo, Poem } from '@/lib/types';

interface Props {
  poem: Poem;
  game: Game;
  groupId: number;
  user: CurrentUser;
  reviewBannedByMe: boolean;
  place?: number;
  onChanged: () => void;
  onError: (message: string) => void;
  onSuccess?: (message: string) => void;
  onEdit: (poem: Poem) => void;
  onOpenAuthor?: (author: PersonInfo) => void;
  reviewsExpanded?: boolean;
  readOnly?: boolean;
}

const PLACE_STYLES: Record<number, { frame: string; badge: string }> = {
  1: {
    frame: 'border-2 border-amber-400 bg-gradient-to-b from-amber-50 via-white to-amber-50/40 shadow-[0_0_24px_rgba(251,191,36,0.35)]',
    badge: 'bg-gradient-to-r from-amber-200 to-yellow-100 text-amber-900 ring-1 ring-amber-400',
  },
  2: {
    frame: 'border-2 border-slate-300 bg-gradient-to-b from-slate-50 via-white to-slate-50/40 shadow-[0_0_18px_rgba(148,163,184,0.3)]',
    badge: 'bg-gradient-to-r from-slate-200 to-slate-100 text-slate-800 ring-1 ring-slate-300',
  },
  3: {
    frame: 'border-2 border-orange-300 bg-gradient-to-b from-orange-50 via-white to-orange-50/40 shadow-[0_0_18px_rgba(217,119,6,0.25)]',
    badge: 'bg-gradient-to-r from-orange-200 to-amber-100 text-orange-900 ring-1 ring-orange-300',
  },
};

export function PoemCard({ poem, game, groupId, user, reviewBannedByMe, place, onChanged, onError, onSuccess, onEdit, onOpenAuthor, reviewsExpanded, readOnly = false }: Props) {
  const phase = readOnly ? 'results' : phaseOfGame(game, Date.now());
  const terms = termsFor(game.format);
  const [liking, setLiking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reviewBody, setReviewBody] = useState('');
  const [sendingReview, setSendingReview] = useState(false);
  const [reviewsOpen, setReviewsOpen] = useState(reviewsExpanded ?? false);
  const [votersOpen, setVotersOpen] = useState(false);
  const [sharing, setSharing] = useState(false);

  const canVote = !readOnly && phase === 'voting';
  const canModerate = !readOnly && phase !== 'results';
  const reviewsAllowed = !poem.reviews_disabled;
  const reviewsVisible = reviewsAllowed && poem.reviews.length > 0;
  const reviewBlockedByBan = reviewBannedByMe && !poem.is_mine;
  const showReviewForm = canVote && reviewsAllowed;
  const showVoters = (phase === 'results' || readOnly) && poem.liked_by.length > 0;
  const placeStyle = place && PLACE_STYLES[place] ? PLACE_STYLES[place] : null;
  const canShare = !readOnly && phase === 'results' && !!place && (poem.is_mine || canModerate);

  const handleLike = async () => {
    if (!canVote || liking) return;
    setLiking(true);
    try {
      await toggleLike(user.vk_id, groupId, poem.id);
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setLiking(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Удалить эту ${terms.workNominative === 'текст песни' ? 'работу' : terms.workNominative}?`)) return;
    setDeleting(true);
    try {
      await deletePoem(user.vk_id, groupId, poem.id);
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setDeleting(false);
    }
  };

  const handleReview = async () => {
    if (!showReviewForm || reviewBlockedByBan || !reviewBody.trim() || sendingReview) return;
    setSendingReview(true);
    try {
      await addReview(user.vk_id, groupId, poem.id, reviewBody.trim());
      setReviewBody('');
      setReviewsOpen(true);
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setSendingReview(false);
    }
  };

  const handleShare = async () => {
    if (!place || sharing) return;
    setSharing(true);
    try {
      const result = await shareResult(buildShareText(place, poem, game.number, game.format));
      if (result === 'copied') {
        if (onSuccess) onSuccess('Текст скопирован — вставьте его в запись ВКонтакте');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setSharing(false);
    }
  };

  return (
    <article id={`poem-card-${poem.id}`} className={`card animate-fade-up overflow-hidden transition ${placeStyle ? placeStyle.frame : ''}`}>
      <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
        <span className="font-ui text-sm font-semibold text-emerald-900">№{poem.number}</span>
        <div className="flex items-center gap-2">
          {place && phase === 'results' && (
            <span
              className={`font-ui inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${PLACE_STYLES[place].badge}`}
            >
              {medalForPlace(place)} {place} место
            </span>
          )}
          {poem.is_mine && !readOnly && (
            <span className="font-ui rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
              {terms.yourItem}
            </span>
          )}
          {canModerate && !poem.is_mine && (
            <button
              onClick={handleDelete}
              disabled={deleting}
              title="Удалить (модерация)"
              aria-label="Удалить (модерация)"
              className="font-ui inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] text-stone-300 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" />
              удалить
            </button>
          )}
        </div>
      </div>

      <div className="px-5 py-4">
        {poem.title && (
          <h3 className="mb-2 text-lg font-semibold leading-tight text-stone-900">{poem.title}</h3>
        )}
        <p className="poem-text text-[15px] text-stone-800">{poem.body}</p>
      </div>

      {phase === 'results' && poem.author && (
        <div className="mx-5 mb-4 flex items-center gap-3 rounded-xl bg-stone-50 px-4 py-3">
          {poem.author.photo_url ? (
            <img src={poem.author.photo_url} alt="" className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-800 font-ui text-sm font-semibold text-white">
              {poem.author.first_name.charAt(0) || '?'}
            </div>
          )}
          <div className="min-w-0">
            <a
              href={`https://vk.com{poem.author.vk_id}`}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                if (onOpenAuthor && poem.author) {
                  e.preventDefault();
                  onOpenAuthor(poem.author);
                }
              }}
              className="font-ui block truncate text-sm font-medium text-emerald-900 underline-offset-2 hover:underline"
            >
              {[poem.author.first_name, poem.author.last_name].filter(Boolean).join(' ') || `id${poem.author.vk_id}`}
            </a>
            <span className="font-ui text-xs text-stone-500">{terms.authorOfItem}</span>
          </div>
        </div>
      )}

      {(canVote || phase === 'results' || readOnly) && (
        <div className="border-t border-stone-100 px-5 py-3">
          <button
            onClick={handleLike}
            disabled={!canVote || liking}
            className={`font-ui inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              poem.liked_by_me && canVote
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : canVote
                  ? 'border border-stone-300 bg-white text-stone-700 hover:border-rose-300 hover:text-rose-600'
                  : 'cursor-default border border-stone-200 bg-stone-50 text-stone-600'
            }`}
          >
            <Heart className={`h-4 w-4 ${poem.liked_by_me ? 'fill-current' : ''}`} />
            {canVote
              ? poem.liked_by_me
                ? 'Ваш голос'
                : 'Голосовать'
              : poem.likes_count}
          </button>

          {showVoters && (
            <button
              onClick={() => setVotersOpen(!votersOpen)}
              className="font-ui ml-1 inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 transition hover:border-emerald-300 hover:text-emerald-800"
            >
              <Users className="h-3.5 w-3.5" />
              Кто проголосовал
            </button>
          )}

          {votersOpen && showVoters && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {poem.liked_by.map((liker) => (
                <a
                  key={liker.vk_id}
                  href={`https://vk.com{liker.vk_id}`}
                  target="_blank"
                  rel="noreferrer"
                  title={[liker.first_name, liker.last_name].filter(Boolean).join(' ')}
                  className="flex items-center gap-1.5 rounded-full bg-stone-100 py-0.5 pl-0.5 pr-2.5 transition hover:bg-stone-200"
                >
                  {liker.photo_url ? (
                    <img src={liker.photo_url} alt="" className="h-5 w-5 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-800 font-ui text-[10px] text-white">
                      {liker.first_name.charAt(0) || '?'}
                    </div>
