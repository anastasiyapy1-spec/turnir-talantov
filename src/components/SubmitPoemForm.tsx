import { useRef, useState } from 'react';
import bridge from '@vkontakte/vk-bridge';
import { Camera, CheckCircle2, ImagePlus, Loader2, PenLine, Send, Share2, Sparkles, Trash2 } from 'lucide-react';
import { submitPoem, updatePoem, uploadWorkImageToStorage } from '@/lib/api';
import { termsFor } from '@/lib/terms';
import { compressImageFile, encodeGameTheme, parseGameTheme } from '@/lib/themeImage';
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
  const initialParsed = editing ? parseGameTheme(editing.body) : { title: '', imageUrl: null };
  const [title, setTitle] = useState(editing?.title ?? '');
  const [body, setBody] = useState(initialParsed.title);
  const [imageData, setImageData] = useState(initialParsed.imageUrl ?? '');
  const [processingImg, setProcessingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [reviewsDisabled, setReviewsDisabled] = useState(editing?.reviewsDisabled ?? defaultReviewsDisabled);
  const [saving, setSaving] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [sharedDone, setSharedDone] = useState(false);
  const remaining = maxPerAuthor - myCount;

  if (justSubmitted) {
    const shareUrl = `https://vk.com{import.meta.env.VITE_VK_APP_ID || ''}#group=${groupId}`;
    const handleViralShare = async () => {
      try {
        await bridge.send('VKWebAppShare', { link: shareUrl });
        setSharedDone(true);
      } catch {
        // Пользователь закрыл окно репоста
      }
    };

    return (
      <div className="card space-y-4 border-emerald-300 bg-gradient-to-b from-emerald-50/70 to-white p-5 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <div className="space-y-1">
          <h3 className="font-ui text-base font-bold text-stone-900">Работа принята на турнир!</h3>
          <p className="font-ui text-xs text-stone-600">
            Поделитесь ссылкой с друзьями или в чатах — первые голоса выведут вашу работу в ТОП!
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleViralShare()}
          className="btn-primary w-full justify-center gap-2 py-3 text-sm shadow-sm"
        >
          <Share2 className="h-4 w-4" />
          {sharedDone ? 'Ссылка отправлена! Позвать ещё друзей' : 'Поделиться и позвать друзей'}
          <Sparkles className="h-4 w-4 text-amber-300" />
        </button>

        <button
          type="button"
          onClick={() => {
            setJustSubmitted(false);
            onSubmitted();
          }}
          className="btn-secondary w-full justify-center text-xs"
        >
          Перейти к списку работ
        </button>
      </div>
    );
  }

  if (!editing && remaining <= 0) {
    return (
      <div className="card px-5 py-4 text-center">
        <p className="font-ui text-sm text-stone-600">
          Вы уже отправили максимальное количество работ для этого выпуска ({maxPerAuthor}).
        </p>
      </div>
    );
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImg(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.72);
      setImageData(compressed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось прикрепить изображение');
    } finally {
      setProcessingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const canSave = terms.isVisual
    ? Boolean(imageData.trim()) && !saving && !processingImg
    : Boolean(body.trim()) && !saving;

  const handleSubmit = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      let finalImageUrl = imageData;
      if (terms.isVisual && imageData.startsWith('data:image')) {
        finalImageUrl = await uploadWorkImageToStorage(vkId, imageData);
      }

      const finalBody = terms.isVisual ? encodeGameTheme(body.trim() || ' ', finalImageUrl) : body.trim();
      if (editing) {
        await updatePoem(vkId, groupId, editing.poemId, title.trim(), finalBody, allowDisableReviews ? reviewsDisabled : null);
        onSubmitted();
      } else {
        await submitPoem(vkId, groupId, title.trim(), finalBody, allowDisableReviews && reviewsDisabled);
        setTitle('');
        setBody('');
        setImageData('');
        setJustSubmitted(true);
      }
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
          placeholder="Название работы (необязательно)"
          maxLength={200}
          className="input"
        />

        {terms.isVisual && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            {!imageData ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={processingImg}
                  className="btn-secondary justify-center border-dashed py-5 text-xs"
                >
                  {processingImg ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4 text-emerald-700" />}
                  Выбрать из галереи
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={processingImg}
                  className="btn-secondary justify-center border-dashed py-5 text-xs"
                >
                  {processingImg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-emerald-700" />}
                  Сделать фото
                </button>
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                <img src={imageData} alt="Предпросмотр работы" loading="lazy" className="mx-auto max-h-72 rounded-lg object-contain" />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-secondary flex-1 py-1.5 text-xs"
                  >
                    Из галереи
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="btn-secondary flex-1 py-1.5 text-xs"
                  >
                    Снять заново
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageData('')}
                    className="btn-danger px-3 py-1.5 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={terms.bodyPlaceholder}
          rows={terms.isVisual ? 3 : 6}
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
