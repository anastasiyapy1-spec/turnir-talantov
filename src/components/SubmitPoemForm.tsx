import { useState } from 'react';
import { Loader2, PenLine, Send } from 'lucide-react';
import { submitPoem, updatePoem } from '@/lib/api';
import { termsFor } from '@/lib/terms';
import type { ContestFormat } from '@/lib/types';

interface Props {
  vkId: string;
  groupId: number;
  format: ContestFormat;
  myCount: number;
  maxPerAuthor?: number;
  allowDisableReviews: boolean;
  defaultReviewsDisabled: boolean;
  onSubmitted: () => void;
  onError: (message: string) => void;
  editing?: {
    poemId: string;
    title: string;
    body: string;
    reviewsDisabled: boolean;
  } | null;
  onCancelEdit?: () => void;
}

export function SubmitPoemForm({
  vkId,
  groupId,
  format,
  myCount,
  maxPerAuthor = 3,
  allowDisableReviews,
  defaultReviewsDisabled,
  onSubmitted,
  onError,
  editing = null,
  onCancelEdit,
}: Props) {
  const terms = termsFor(format);
  const [title, setTitle] = useState(editing?.title ?? '');
  const [body, setBody] = useState(editing?.body ?? '');
  const [reviewsDisabled, setReviewsDisabled] = useState(editing?.reviewsDisabled ?? defaultReviewsDisabled);
  const [saving, setSaving] = useState(false);
  const remaining = maxPerAuthor - myCount;

  if (!editing && remaining <= 0) {
    return (
      <div className="card px-5 py-4 text-center">
        <p className="font-ui text-sm text-stone-600">
          Вы уже отправили максимальное количество работ для этого выпуска ({maxPerAuthor}).
        </p>
      </div>
    );
  }

  const canSave = body.trim() && !saving;

  const handleSubmit = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      if (editing) {
        await updatePoem(vkId, groupId, editing.poemId, title.trim(), body.trim(), allowDisableReviews ? reviewsDisabled : null);
      } else {
        await submitPoem(vkId, groupId, title.trim(), body.trim(), allowDisableReviews && reviewsDisabled);
      }
      onSubmitted();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка отправки');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`card p-5 ${editing ? 'border-emerald-400 ring-1 ring-emerald-200' : ''}`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-ui flex items-center gap-2 text-base font-semibold text-stone-900">
          {editing ? (
            <>
              <PenLine className="h-4 w-4 text-emerald-700" />
              {terms.editTitle}
            </>
          ) : (
            terms.submitTitle
          )}
        </h2>
        {!editing && (
          <span className="font-ui rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
            {myCount} / {maxPerAuthor} · осталось {remaining}
          </span>
        )}
      </div>
      <div className="space-y-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Название (необязательно)"
          maxLength={200}
          className="input"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={terms.bodyPlaceholder}
          rows={6}
          maxLength={5000}
          className="input resize-y"
        />
        {allowDisableReviews && (
          <label className="font-ui flex cursor-pointer items-center gap-2.5 rounded-xl bg-stone-50 px-3.5 py-2.5 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={reviewsDisabled}
              onChange={(e) => setReviewsDisabled(e.target.checked)}
              className="h-4 w-4 accent-emerald-800"
            />
            Запретить рецензии к этой работе
          </label>
        )}
        <div className="flex gap-2">
          <button onClick={handleSubmit} disabled={!canSave} className="btn-primary flex-1">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {editing ? 'Сохранить' : 'Отправить на конкурс'}
          </button>
          {editing && onCancelEdit && (
            <button onClick={onCancelEdit} className="btn-secondary" disabled={saving}>
              Отмена
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
