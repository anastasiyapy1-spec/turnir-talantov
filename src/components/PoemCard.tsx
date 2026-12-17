import { ChevronDown, ChevronUp, Heart, MessageSquareOff, PenLine, Send, Share2, Shield, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { addReview, deletePoem, deleteReview, toggleLike } from '@/lib/api';
import { buildShareText, formatMsk, medalForPlace, phaseOfGame } from '@/lib/phase';
import { termsFor } from '@/lib/terms';
import { checkIsGroupMember } from '@/lib/vk';
import { parseGameTheme } from '@/lib/themeImage';
import { shareResult } from '@/lib/vk';
import type { CurrentUser, Game, PersonInfo, Poem } from '@/lib/types';

const MY_REVIEWS_KEY = 'turnir_my_reviews_v1';
const VK_PROFILE_BASE = ['https://vk.com', 'id'].join('/');

function loadMyReviewIds(): string[] {
  try {
    const raw = localStorage.getItem(MY_REVIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveMyReviewIds(ids: string[]) {
  try {
    localStorage.setItem(MY_REVIEWS_KEY, JSON.stringify(ids.slice(-200)));
  } catch {
    /* ignore */
  }
}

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

export function PoemCard({
  poem,
  game,
  groupId,
  user,
  reviewBannedByMe,
  place,
  onChanged,
  onError,
  onSuccess,
  onEdit,
  onOpenAuthor,
  reviewsExpanded,
  readOnly = false,
}: Props) {
  const phase = readOnly ? 'results' : phaseOfGame(game, Date.now());
  const terms = termsFor(game.format);
  const [liking, setLiking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reviewBody, setReviewBody] = useState('');
  const [sendingReview, setSendingReview] = useState(false);
  const [reviewsOpen, setReviewsOpen] = useState(reviewsExpanded ?? false);
  const [votersOpen, setVotersOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [myReviewIds, setMyReviewIds] = useState<string[]>(() => loadMyReviewIds());

  const canVote = !readOnly && phase === 'voting';
  const canModerate = !readOnly && phase !== 'results';
  const reviewsAllowed = !poem.reviews_disabled;

  const visibleReviews =
    phase === 'results' || readOnly
      ? poem.reviews
      : poem.reviews.filter((r) => myReviewIds.includes(r.id));

  const reviewsVisible = reviewsAllowed && visibleReviews.length > 0;
  const reviewBlockedByBan = reviewBannedByMe && !poem.is_mine;
  const showReviewForm = canVote && reviewsAllowed;
  const showVoters = (phase === 'results' || readOnly) && poem.liked_by.length > 0;
  const placeStyle = place && PLACE_STYLES[place] ? PLACE_STYLES[place] : null;
  const canShare = !readOnly && phase === 'results' && !!place && (poem.is_mine || canModerate);

  const handleLike = async () => {
    if (!canVote || liking) return;
    setLiking(true);
    try {
          if (!poem.liked_by_me && game.subscribers_only && groupId > 0) {
      const isMember = await checkIsGroupMember(groupId, user.vk_id);
      if (!isMember) {
        onError('Голосовать в этом конкурсе могут только подписчики сообщества ВК. Подпишитесь на группу и попробуйте снова.');
        return;
      }
    }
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
      const createdId = await addReview(user.vk_id, groupId, poem.id, reviewBody.trim());
      if (typeof createdId === 'string' && createdId) {
        const nextIds = [...myReviewIds, createdId];
        setMyReviewIds(nextIds);
        saveMyReviewIds(nextIds);
      }
      setReviewBody('');
      setReviewsOpen(true);
      if (onSuccess) onSuccess('Рецензия отправлена (до подведения итогов видна только вам)');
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
      if (result === 'copied' && onSuccess) {
        onSuccess('Текст скопирован — вставьте его в запись ВКонтакте');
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
        {(() => {
          const parsedWork = parseGameTheme(poem.body);
          return (
            <>
              {parsedWork.imageUrl && (
                <a
                  href={parsedWork.imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mb-3 block overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                >
                  <img
                    src={parsedWork.imageUrl}
                    alt={poem.title || `Работа №${poem.number}`}
                    className="mx-auto max-h-96 w-full object-contain"
                  />
                </a>
              )}
              {parsedWork.title && <p className="poem-text text-[15px] text-stone-800">{parsedWork.title}</p>}
            </>
          );
        })()}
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
              href={`${VK_PROFILE_BASE}${poem.author.vk_id}`}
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
          <div className="flex flex-wrap items-center gap-2">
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
              {canVote ? (poem.liked_by_me ? 'Ваш голос' : 'Голосовать') : poem.likes_count}
            </button>

            {showVoters && (
              <button
                onClick={() => setVotersOpen(!votersOpen)}
                className="font-ui inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 transition hover:border-emerald-300 hover:text-emerald-800"
              >
                <Users className="h-3.5 w-3.5" />
                Кто проголосовал
              </button>
            )}

            {canShare && (
              <button
                onClick={handleShare}
                disabled={sharing}
                className="font-ui ml-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-900 disabled:opacity-50"
              >
                <Share2 className="h-3.5 w-3.5" />
                {sharing ? 'Публикуем…' : 'Поделиться результатом'}
              </button>
            )}
          </div>

          {votersOpen && showVoters && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {poem.liked_by.map((liker) => (
                <a
                  key={liker.vk_id}
                  href={`${VK_PROFILE_BASE}${liker.vk_id}`}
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
                  )}
                  <span className="font-ui text-xs text-stone-700">
                    {[liker.first_name, liker.last_name].filter(Boolean).join(' ')}
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {showReviewForm && (
        <div className="border-t border-stone-100 px-5 py-3">
          <div className="flex gap-2">
            <input
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              placeholder="Анонимная рецензия (до итогов видна только вам)…"
              maxLength={1000}
              disabled={reviewBlockedByBan}
              className="input flex-1"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleReview();
              }}
            />
            <button
              onClick={handleReview}
              disabled={reviewBlockedByBan || !reviewBody.trim() || sendingReview}
              className="btn-primary shrink-0 px-3"
              aria-label="Отправить рецензию"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {!reviewsAllowed && (canVote || phase === 'results' || readOnly) && (
        <div className="font-ui flex items-center gap-1.5 border-t border-stone-100 px-5 py-2.5 text-xs text-stone-400">
          <MessageSquareOff className="h-3.5 w-3.5" />
          Автор запретил рецензии к этой работе
        </div>
      )}

      {reviewsVisible && (
        <div className="border-t border-stone-100">
          <button
            onClick={() => setReviewsOpen(!reviewsOpen)}
            className="font-ui flex w-full items-center justify-between px-5 py-2.5 text-sm text-stone-600 transition hover:bg-stone-50"
          >
            <span className="flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-stone-400" />
              {phase === 'voting'
                ? `Ваши рецензии (${visibleReviews.length}) — видны только вам до итогов`
                : `Рецензии (${visibleReviews.length})`}
            </span>
            {reviewsOpen ? (
              <ChevronUp className="h-4 w-4 text-stone-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-stone-400" />
            )}
          </button>
          {reviewsOpen && (
            <div className="space-y-2 bg-stone-50/60 px-5 pb-3">
              {visibleReviews.map((review) => (
                <div key={review.id} className="rounded-xl bg-white px-3.5 py-2.5">
                  <p className="text-sm leading-relaxed text-stone-700">{review.body}</p>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="font-ui flex items-center gap-1 text-xs text-stone-400">
                      <Shield className="h-3 w-3" />
                      Анонимно · {formatMsk(review.created_at)}
                    </span>
                    {canModerate && (
                      <button
                        onClick={async () => {
                          try {
                            await deleteReview(user.vk_id, groupId, review.id);
                            onChanged();
                          } catch (err) {
                            onError(err instanceof Error ? err.message : 'Ошибка');
                          }
                        }}
                        className="font-ui text-xs text-red-600 hover:underline"
                      >
                        Удалить
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!readOnly && (poem.is_mine || canModerate) && phase !== 'results' && (
        <div className="flex items-center justify-end gap-2 border-t border-stone-100 px-5 py-2.5">
          {poem.is_mine && phase === 'submission' && (
            <button onClick={() => onEdit(poem)} className="btn-secondary px-3 py-1.5 text-xs">
              <PenLine className="h-3.5 w-3.5" />
              Редактировать
            </button>
          )}
          {poem.is_mine && (
            <button onClick={handleDelete} disabled={deleting} className="btn-danger px-3 py-1.5 text-xs">
              <Trash2 className="h-3.5 w-3.5" />
              Удалить
            </button>
          )}
        </div>
      )}
    </article>
  );
}
