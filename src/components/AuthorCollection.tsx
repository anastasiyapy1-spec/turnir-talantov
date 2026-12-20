import { ArrowLeft, BookCopy, ChevronDown, ChevronUp, Download, FileText, Heart, Loader2, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getAuthorCollection } from '@/lib/api';
import { openAuthorCollectionPdf } from '@/lib/collectionPdf';
import { placeByPoemId } from '@/lib/phase';
import { termsFor } from '@/lib/terms';
import { buildPersonalCollectionText } from '@/lib/texts';
import { parseGameTheme } from '@/lib/themeImage';
import type { CollectionGame, ContestFormat, PersonInfo, Poem } from '@/lib/types';
import { displayName, plural } from '@/lib/types';
import { sendText } from '@/lib/vk';

interface Props {
  viewerVkId: string;
  groupId: number;
  groupTitle?: string;
  format: ContestFormat;
  author: PersonInfo;
  currentGame: { number: number; theme: string } | null;
  currentPoems: Poem[];
  isSelf: boolean;
  onBack: () => void;
  onError: (message: string) => void;
  onSuccess?: (message: string) => void;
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

function medalForPlace(place: number): string {
  if (place === 1) return '🥇';
  if (place === 2) return '🥈';
  return '🥉';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function AuthorCollection({
  viewerVkId,
  groupId,
  groupTitle,
  format,
  author,
  currentGame,
  currentPoems,
  isSelf,
  onBack,
  onError,
  onSuccess,
}: Props) {
  const terms = termsFor(format);
  const [games, setGames] = useState<CollectionGame[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [openReviews, setOpenReviews] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const rawList = await getAuthorCollection(viewerVkId, groupId, author.vk_id);
        if (cancelled) return;
        const list = Array.isArray(rawList) ? rawList : [];
        const merged: CollectionGame[] = [];
        if (isSelf && currentGame && Array.isArray(currentPoems) && currentPoems.length > 0) {
          const own = currentPoems.filter((p) => p.is_mine || p.author?.vk_id === author.vk_id);
          if (own.length > 0) merged.push({ ...currentGame, finished: false, poems: own });
        }
        for (const g of list) {
          if (!g || !Array.isArray(g.poems)) continue;
          if (merged.some((m) => m.number === g.number && !g.finished)) continue;
          merged.push(g);
        }
        setGames(merged);
      } catch (err) {
        if (!cancelled) {
          setGames([]);
          onError(err instanceof Error ? err.message : 'Ошибка загрузки сборника');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [viewerVkId, groupId, author.vk_id, currentGame, currentPoems, isSelf, onError]);

  const placeMaps = useMemo(() => {
    const maps = new Map<number, Map<string, number>>();
    for (const g of games ?? []) maps.set(g.number, placeByPoemId(Array.isArray(g.poems) ? g.poems : []));
    return maps;
  }, [games]);

  const entries = useMemo(
    () => (games ?? []).flatMap((g) => (Array.isArray(g.poems) ? g.poems : []).map((p) => ({ game: g, poem: p }))),
    [games]
  );

  const finishedEntries = entries.filter((e) => e.game.finished);
  const totalPoems = entries.length;
  const prizeCount = finishedEntries.filter((e) => placeMaps.get(e.game.number)?.has(e.poem.id)).length;
  const totalVotes = finishedEntries.reduce((sum, e) => sum + e.poem.likes_count, 0);
  const shareAll = async () => {
    setSharing(true);
    try {
      const text = buildPersonalCollectionText(
        displayName(author),
        entries.map((e) => {
          const parsedWork = parseGameTheme(e.poem.body);
          const workDescription = parsedWork.imageUrl
            ? `[Графическая работа]${parsedWork.title.trim() ? ` — ${parsedWork.title.trim()}` : ''}`
            : parsedWork.title;
          return {
            gameNumber: e.game.number,
            gameTheme: parseGameTheme(e.game.theme).title,
            poem: { ...e.poem, body: workDescription },
          };
        }),
        format,
        { communityName: groupTitle, groupId }
      );
      const baseApp = ['https://vk.ru', 'app54945253'].join('/');
      const link = groupId > 0 ? `${baseApp}#group=${groupId}` : baseApp;
      const res = await sendText(text, { link });
      if (res === 'copied' && onSuccess) {
        onSuccess('Сборник готов к отправке и скопирован в буфер обмена');
      }
    } catch {
      onError('Не удалось подготовить отправку сборника');
    } finally {
      setSharing(false);
    }
  };

  const downloadHtmlAlbum = () => {
    const authorTitle = escapeHtml(displayName(author));
    const cardsHtml = entries
      .map(({ game, poem }) => {
        const parsedGame = parseGameTheme(game.theme);
        const parsedWork = parseGameTheme(poem.body);
        const place = game.finished ? placeMaps.get(game.number)?.get(poem.id) : undefined;
        const imgTag = parsedWork.imageUrl
          ? `<img src="${parsedWork.imageUrl}" alt="" style="max-width:100%;max-height:520px;border-radius:12px;margin:12px 0;display:block;" />`
          : '';
        const textTag = parsedWork.title.trim()
          ? `<p style="white-space:pre-wrap;line-height:1.6;color:#292524;">${escapeHtml(parsedWork.title)}</p>`
          : '';
        return `<div style="background:#fff;border:1px solid #e7e5e4;border-radius:16px;padding:20px;margin-bottom:18px;"><div style="font-size:13px;color:#065f46;font-weight:600;">Выпуск №${game.number} — «${escapeHtml(parsedGame.title)}» ${place ? `· ${medalForPlace(place)} ${place} место` : ''}</div>${poem.title ? `<h2 style="margin:8px 0;font-size:20px;color:#1c1917;">${escapeHtml(poem.title)}</h2>` : ''}${imgTag}${textTag}</div>`;
      })
      .join('');

    const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Сборник — ${authorTitle}</title></head><body style="font-family:Georgia,serif;background:#fffdf9;color:#1c1917;max-width:720px;margin:24px auto;padding:20px;border:3px double #b45309;border-radius:16px;"><h1>Творческий сборник: ${authorTitle}</h1><p style="color:#57534e;">Работ: ${totalPoems} · Призовых мест: ${prizeCount} · Голосов: ${totalVotes}</p>${cardsHtml}</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sbornik-${author.vk_id}.html`;
    a.click();
    URL.revokeObjectURL(url);
    if (onSuccess) onSuccess('Сборник сохранён в файл (.html) — откройте его в браузере и нажмите «Печать → Сохранить как PDF»');
  };

  const handleExportPdf = () => {
    const opened = openAuthorCollectionPdf({
      authorName: displayName(author),
      communityName: groupTitle,
      totalPoems,
      prizeCount,
      totalVotes,
      entries: entries.map(({ game, poem }) => ({
        gameNumber: game.number,
        gameTheme: game.theme,
        finished: game.finished,
        place: game.finished ? placeMaps.get(game.number)?.get(poem.id) : undefined,
        poem,
      })),
    });
    if (!opened) {
      downloadHtmlAlbum();
    }
  };

  const sendPoem = async (poem: Poem) => {
    const parsedBody = parseGameTheme(poem.body);
    const workText = parsedBody.imageUrl
      ? `[Графическая работа]${parsedBody.title.trim() ? ` — ${parsedBody.title.trim()}` : ''}`
      : parsedBody.title;
    const baseApp = ['https://vk.ru', 'app54945253'].join('/');
    const link = groupId > 0 ? `${baseApp}#group=${groupId}` : baseApp;
    const text = [
      poem.title || `${terms.itemNumberLabel}${poem.number}`,
      '',
      workText,
      '',
      `👉 Перейти в конкурс: ${link}`,
      `✨ Создать свой конкурс: ${baseApp}`,
    ]
      .filter((line) => line !== undefined)
      .join('\n');
    try {
      const res = await sendText(text, { link });
      if (res === 'copied' && onSuccess) onSuccess('Работа готова к отправке и скопирована в буфер обмена');
    } catch {
      onError('Не удалось подготовить отправку работы');
    }
  };

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="btn-secondary">
        <ArrowLeft className="h-4 w-4" />
        <span>Назад</span>
      </button>

      <section className="card p-5">
        <div className="flex items-center gap-3">
          {author.photo_url ? (
            <img src={author.photo_url} alt="" className="h-11 w-11 rounded-full object-cover" />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-800 font-ui text-base font-semibold text-white">
              {(author.first_name || author.vk_id).charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-ui text-base font-semibold leading-tight text-stone-900">
              {isSelf ? terms.collectionTab : `Сборник: ${displayName(author)}`}
            </h2>
            <p className="font-ui text-xs text-stone-500">{terms.collectionHistory}</p>
          </div>
        </div>
        <p className="font-ui mt-3 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
          {terms.countLabel}: {totalPoems} • Призовых мест: {prizeCount} • Всего голосов: {totalVotes}
        </p>
        {isSelf && totalPoems > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={handleExportPdf} className="btn-primary flex-1 text-xs">
              <FileText className="h-4 w-4" />
              <span>Красивый сборник (PDF)</span>
            </button>
            <button type="button" onClick={() => void shareAll()} disabled={sharing} className="btn-secondary flex-1 text-xs">
              {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookCopy className="h-4 w-4" />}
              <span>Отправить сборник</span>
            </button>
          </div>
        )}
      </section>

      {loading && (
        <div className="card px-5 py-8 text-center">
          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-emerald-700" />
          <p className="font-ui text-sm text-stone-500">Загрузка сборника…</p>
        </div>
      )}

      {!loading && entries.length === 0 && (
        <div className="card px-5 py-8 text-center">
          <p className="font-ui text-sm text-stone-500">
            {isSelf ? terms.emptyCollection : `В завершённых выпусках работ этого ${terms.author}а пока нет.`}
          </p>
        </div>
      )}

      {!loading &&
        entries.map(({ game, poem }) => {
          const place = game.finished ? placeMaps.get(game.number)?.get(poem.id) : undefined;
          const style = place ? PLACE_STYLES[place] : null;
          const reviews = Array.isArray(poem.reviews) ? poem.reviews : [];
          const reviewsOpen = openReviews[poem.id] ?? false;
          const parsedGame = parseGameTheme(game.theme);
          const parsedWork = parseGameTheme(poem.body);

          return (
            <article key={poem.id} className={`card animate-fade-up overflow-hidden ${style ? style.frame : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-3">
                <div className="min-w-0">
                  <p className="font-ui text-sm font-semibold text-emerald-900">
                    Выпуск №{game.number} — Тема: «{parsedGame.title}»
                  </p>
                  {!game.finished && (
                    <p className="font-ui text-xs text-amber-700">В текущем выпуске (скрыто от других до итогов)</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {place && style && (
                    <span className={`font-ui inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}>
                      {medalForPlace(place)} {place} место
                    </span>
                  )}
                  {game.finished && poem.likes_count > 0 && (
                    <span className="font-ui inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                      <Heart className="h-3 w-3 fill-current" />
                      <span>{poem.likes_count} {plural(poem.likes_count, 'голос', 'голоса', 'голосов')}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="px-5 py-4">
                {poem.title && <h3 className="mb-2 text-lg font-semibold leading-tight text-stone-900">{poem.title}</h3>}
                {parsedWork.imageUrl && (
                  <a
                    href={parsedWork.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mb-3 block overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                  >
                    <img
                      src={parsedWork.imageUrl}
                      alt={poem.title || 'Графическая работа'}
                      className="mx-auto max-h-80 w-full object-contain"
                    />
                  </a>
                )}
                {parsedWork.title.trim() && (
                  <p className="poem-text text-[15px] text-stone-800">{parsedWork.title}</p>
                )}
                {isSelf && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {parsedWork.imageUrl && (
                      <a
                        href={parsedWork.imageUrl}
                        download={`${poem.title || `rabota-${poem.number}`}.jpg`}
                        className="btn-secondary text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Скачать фото</span>
                      </a>
                    )}
                    <button type="button" onClick={() => void sendPoem(poem)} className="btn-secondary text-xs">
                      <Send className="h-3.5 w-3.5" />
                      <span>Поделиться в ВК</span>
                    </button>
                  </div>
                )}
              </div>

              {reviews.length > 0 && (
                <div className="border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setOpenReviews((prev) => ({ ...prev, [poem.id]: !reviewsOpen }))}
                    className="font-ui flex w-full items-center justify-between px-5 py-2.5 text-sm text-stone-600 transition hover:bg-stone-50"
                  >
                    <span>Рецензии ({reviews.length})</span>
                    {reviewsOpen ? (
                      <ChevronUp className="h-4 w-4 text-stone-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-stone-400" />
                    )}
                  </button>
                  {reviewsOpen && (
                    <div className="space-y-2 bg-stone-50/60 px-5 pb-3">
                      {reviews.map((review) => (
                        <div key={review.id} className="rounded-xl bg-white px-3.5 py-2.5">
                          <p className="text-sm leading-relaxed text-stone-700">{review.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
    </div>
  );
}
