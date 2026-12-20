import { parseGameTheme } from './themeImage';
import type { Poem } from './types';

export interface CollectionPdfEntry {
  gameNumber: number;
  gameTheme: string;
  finished: boolean;
  place?: number;
  poem: Poem;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function placeBadgeText(place?: number): string {
  if (place === 1) return '🥇 I место';
  if (place === 2) return '🥈 II место';
  if (place === 3) return '🥉 III место';
  return '';
}

export function openAuthorCollectionPdf(params: {
  authorName: string;
  communityName?: string;
  totalPoems: number;
  prizeCount: number;
  totalVotes: number;
  entries: CollectionPdfEntry[];
}): boolean {
  const win = window.open('', '_blank', 'width=900,height=750');
  if (!win) return false;

  const authorTitle = escapeHtml(params.authorName);
  const orgTitle = escapeHtml(params.communityName || 'Платформа творческих конкурсов «Турнир талантов»');
  const todayStr = new Date().toLocaleDateString('ru-RU');

  const worksHtml = params.entries
    .map((entry, idx) => {
      const parsedTheme = parseGameTheme(entry.gameTheme);
      const parsedWork = parseGameTheme(entry.poem.body);
      const badge = entry.finished ? placeBadgeText(entry.place) : '';
      const imgHtml = parsedWork.imageUrl
        ? `<div class="work-img-wrap"><img src="${parsedWork.imageUrl}" alt="" /></div>`
        : '';
      const bodyHtml = parsedWork.title.trim()
        ? `<div class="work-body">${escapeHtml(parsedWork.title)}</div>`
        : '';

      return [
        '<div class="work-card">',
        '<div class="work-meta">',
        `<span>Выпуск №${entry.gameNumber} · Тема: «${escapeHtml(parsedTheme.title)}»</span>`,
        badge ? `<span class="place-pill">${badge}</span>` : '',
        '</div>',
        entry.poem.title ? `<h2 class="work-title">${escapeHtml(entry.poem.title)}</h2>` : `<h2 class="work-title">Произведение №${idx + 1}</h2>`,
        imgHtml,
        bodyHtml,
        entry.finished && entry.poem.likes_count > 0
          ? `<div class="work-likes">Поддержка читателей: ${entry.poem.likes_count}</div>`
          : '',
        '</div>',
      ].join('');
    })
    .join('');

  const docHtml = [
    '<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8" />',
    `<title>Творческий сборник — ${authorTitle}</title>`,
    '<style>',
    '@page { size: A4 portrait; margin: 16mm; }',
    '* { box-sizing: border-box; }',
    "body { margin: 0; padding: 0; font-family: 'Georgia', 'Times New Roman', serif; color: #1c1917; background: #fff; }",
    '.cover { min-height: 255mm; border: 4px double #b45309; padding: 20mm 16mm; display: flex; flex-direction: column; justify-content: space-between; text-align: center; background: #fffdf9; page-break-after: always; }',
    '.cover-org { font-size: 13pt; font-weight: bold; text-transform: uppercase; letter-spacing: 1.5px; color: #57534e; }',
    '.cover-sub { font-family: sans-serif; font-size: 9pt; color: #78716c; margin-top: 6px; }',
    '.cover-title { font-size: 34pt; font-weight: bold; letter-spacing: 3px; color: #1c1917; margin-top: 28mm; }',
    '.cover-author { font-size: 24pt; font-weight: bold; color: #064e3b; margin-top: 10mm; border-bottom: 1px solid #d6d3d1; display: inline-block; padding: 0 24px 8px; }',
    '.cover-stats { margin-top: 18mm; font-family: sans-serif; font-size: 11pt; color: #44403c; background: #fef3c7; border: 1px solid #f59e0b; border-radius: 12px; padding: 12px 20px; display: inline-block; }',
    '.cover-footer { font-family: sans-serif; font-size: 9pt; color: #78716c; margin-top: auto; }',
    '.work-card { border: 1px solid #e7e5e4; border-radius: 12px; padding: 14mm; margin-bottom: 10mm; page-break-inside: avoid; background: #fff; }',
    '.work-meta { display: flex; justify-content: space-between; align-items: center; font-family: sans-serif; font-size: 9.5pt; color: #065f46; font-weight: bold; border-bottom: 1px solid #f5f5f4; padding-bottom: 6px; margin-bottom: 10px; }',
    '.place-pill { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; border-radius: 20px; padding: 2px 10px; font-size: 9pt; }',
    '.work-title { font-size: 16pt; margin: 6px 0 12px; color: #1c1917; }',
    '.work-body { white-space: pre-wrap; font-size: 12pt; line-height: 1.65; color: #292524; }',
    '.work-img-wrap { text-align: center; margin: 10px 0; }',
    '.work-img-wrap img { max-width: 100%; max-height: 130mm; border-radius: 8px; }',
    '.work-likes { margin-top: 10px; font-family: sans-serif; font-size: 9pt; color: #78716c; }',
    '</style></head><body>',
    '<div class="cover">',
    `<div><div class="cover-org">${orgTitle}</div><div class="cover-sub">Авторский альманах избранных произведений</div></div>`,
    `<div><div class="cover-title">ТВОРЧЕСКИЙ СБОРНИК</div><div class="cover-author">${authorTitle}</div><br/><div class="cover-stats">Произведений: <strong>${params.totalPoems}</strong> · Призовых мест: <strong>${params.prizeCount}</strong> · Голосов читателей: <strong>${params.totalVotes}</strong></div></div>`,
    `<div class="cover-footer">Сформировано на платформе «Турнир талантов» · ${todayStr}</div>`,
    '</div>',
    worksHtml,
    '</body></html>',
  ].join('');

  win.document.write(docHtml);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    win.print();
  }, 350);
  return true;
}
