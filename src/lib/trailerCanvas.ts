import { parseGameTheme } from './themeImage';
import type { Poem } from './types';

export interface TrailerWorkItem {
  place: number;
  likes: number;
  poem: Poem;
  authorName?: string;
}

export interface TrailerParams {
  gameTheme: string;
  gameNumber: number;
  isKids: boolean;
  items: TrailerWorkItem[];
  onProgress?: (percent: number) => void;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4
): number {
  const words = text.split(/\s+/);
  let line = '';
  let currY = y;
  let linesCount = 0;

  for (let i = 0; i < words.length; i++) {
    const test = line + words[i] + ' ';
    if (ctx.measureText(test).width > maxWidth && i > 0) {
      ctx.fillText(line.trim(), x, currY);
      line = words[i] + ' ';
      currY += lineHeight;
      linesCount++;
      if (linesCount >= maxLines) return currY;
    } else {
      line = test;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, currY);
    currY += lineHeight;
  }
  return currY;
}

export async function generateContestTrailerVideo(params: TrailerParams): Promise<Blob> {
  const W = 720;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const sorted = [...params.items].sort((a, b) => {
    const pa = a.place > 0 ? a.place : 999;
    const pb = b.place > 0 ? b.place : 999;
    if (pa !== pb) return pa - pb;
    return b.likes - a.likes;
  });

  const prizeWorks = sorted.filter((it) => it.place >= 1 && it.place <= 3);
  const topWorks = (prizeWorks.length > 0 ? prizeWorks : sorted).slice(0, 8);

  const loadedImages = await Promise.all(
    topWorks.map((it) => {
      const parsed = parseGameTheme(it.poem.body);
      return parsed.imageUrl ? loadImg(parsed.imageUrl) : Promise.resolve(null);
    })
  );

  const stream = canvas.captureStream(25);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const bgPrimary = params.isKids ? '#fef3c7' : '#0f172a';
  const bgSecondary = params.isKids ? '#fde68a' : '#1e293b';
  const textMain = params.isKids ? '#1c1917' : '#f8fafc';
  const accent = params.isKids ? '#d97706' : '#10b981';

  const drawFrame = (slideIdx: number, progress: number) => {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, bgPrimary);
    grad.addColorStop(1, bgSecondary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('ТУРНИР ТАЛАНТОВ · ИТОГИ ВЫПУСКА №' + params.gameNumber, W / 2, 95);

    if (slideIdx === -1) {
      ctx.fillStyle = textMain;
      ctx.font = 'bold 54px sans-serif';
      drawWrappedText(ctx, params.gameTheme || 'Творческий турнир', W / 2, H / 2 - 60, W - 100, 66, 4);
      ctx.fillStyle = accent;
      ctx.font = '600 30px sans-serif';
      ctx.fillText(`Победители выпуска (${topWorks.length})`, W / 2, H / 2 + 180);
      return;
    }

    const item = topWorks[slideIdx];
    const work = item.poem;
    const img = loadedImages[slideIdx];
    const parsed = parseGameTheme(work.body);
    const badgeText = item.place >= 1 && item.place <= 3 ? `${item.place} МЕСТО` : 'ПОБЕДИТЕЛЬ';

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 150, 140, 300, 56, 28);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`${badgeText} · ❤️ ${item.likes}`, W / 2, 177);

    const zoom = 1 + progress * 0.05;
    if (img) {
      const boxW = W - 100;
      const boxH = 620;
      const scale = Math.min(boxW / img.width, boxH / img.height) * zoom;
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(50, 230, boxW, boxH, 24);
      ctx.clip();
      ctx.drawImage(img, (W - dw) / 2, 230 + (boxH - dh) / 2, dw, dh);
      ctx.restore();
    } else if (parsed.title) {
      ctx.fillStyle = textMain;
      ctx.font = 'italic 32px Georgia, serif';
      drawWrappedText(ctx, parsed.title, W / 2, 340, W - 120, 44, 10);
    }

    ctx.fillStyle = textMain;
    ctx.font = 'bold 36px sans-serif';
    const afterTitleY = drawWrappedText(ctx, work.title || `Работа №${work.number}`, W / 2, 910, W - 100, 44, 2);

    const displayAuthor =
      item.authorName ||
      (work.author ? [work.author.first_name, work.author.last_name].filter(Boolean).join(' ') : '');
    if (displayAuthor) {
      ctx.fillStyle = accent;
      ctx.font = '600 30px sans-serif';
      ctx.fillText(displayAuthor, W / 2, afterTitleY + 25);
    }

    ctx.fillStyle = params.isKids ? '#78716c' : '#94a3b8';
    ctx.font = '22px sans-serif';
    ctx.fillText('Участвуй и побеждай в «Турнире талантов» ВКонтакте', W / 2, H - 65);
  };

  recorder.start();
  const totalSlides = topWorks.length + 1;
  const framesPerSlide = 45;

  for (let s = -1; s < topWorks.length; s++) {
    for (let f = 0; f < framesPerSlide; f++) {
      drawFrame(s, f / framesPerSlide);
      const done = ((s + 1) * framesPerSlide + f) / (totalSlides * framesPerSlide);
      params.onProgress?.(Math.min(99, Math.round(done * 100)));
      await new Promise((r) => setTimeout(r, 40));
    }
  }

  return new Promise((resolve) => {
    recorder.onstop = () => {
      params.onProgress?.(100);
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.stop();
  });
}
