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
  communityTitle?: string;
  isKids: boolean;
  isVip?: boolean;
  singleWinner?: boolean;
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

function startVipMusicTrack(durationSec: number): {
  stream: MediaStream | null;
  stop: () => void;
} {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return { stream: null, stop: () => {} };

    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(dest);

    // Торжественные фанфары + праздничный аккомпанемент (До мажор / Соль мажор)
    const notes: Array<{ freq: number; start: number; dur: number; type: OscillatorType; vol: number }> = [
      { freq: 523.25, start: 0.0, dur: 0.28, type: 'triangle', vol: 0.5 }, // C5
      { freq: 659.25, start: 0.25, dur: 0.28, type: 'triangle', vol: 0.55 }, // E5
      { freq: 783.99, start: 0.5, dur: 0.35, type: 'triangle', vol: 0.6 }, // G5
      { freq: 1046.5, start: 0.85, dur: 0.9, type: 'triangle', vol: 0.7 }, // C6
      { freq: 261.63, start: 0.85, dur: 1.4, type: 'sine', vol: 0.45 }, // C4 бас
      { freq: 659.25, start: 1.85, dur: 0.35, type: 'triangle', vol: 0.5 }, // E5
      { freq: 783.99, start: 2.2, dur: 0.35, type: 'triangle', vol: 0.55 }, // G5
      { freq: 880.0, start: 2.55, dur: 0.45, type: 'triangle', vol: 0.6 }, // A5
      { freq: 987.77, start: 3.05, dur: 0.45, type: 'triangle', vol: 0.6 }, // B5
      { freq: 1046.5, start: 3.55, dur: 1.2, type: 'triangle', vol: 0.75 }, // C6
      { freq: 392.0, start: 3.55, dur: 1.5, type: 'sine', vol: 0.45 }, // G4
    ];

    const now = ctx.currentTime + 0.05;
    const loops = Math.max(1, Math.ceil(durationSec / 4.8));

    for (let l = 0; l < loops; l++) {
      const offset = l * 4.8;
      for (const n of notes) {
        if (offset + n.start > durationSec) continue;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.freq, now + offset + n.start);

        gain.gain.setValueAtTime(0.001, now + offset + n.start);
        gain.gain.exponentialRampToValueAtTime(n.vol, now + offset + n.start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + n.start + n.dur);

        osc.connect(gain);
        gain.connect(master);
        osc.start(now + offset + n.start);
        osc.stop(now + offset + n.start + n.dur + 0.03);
      }
    }

    return {
      stream: dest.stream,
      stop: () => {
        try {
          void ctx.close();
        } catch {}
      },
    };
  } catch {
    return { stream: null, stop: () => {} };
  }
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
  const topWorks = params.singleWinner
    ? sorted.slice(0, 1)
    : (prizeWorks.length > 0 ? prizeWorks : sorted).slice(0, 8);

  const loadedImages = await Promise.all(
    topWorks.map((it) => {
      const parsed = parseGameTheme(it.poem.body);
      return parsed.imageUrl ? loadImg(parsed.imageUrl) : Promise.resolve(null);
    })
  );

  const isVip = params.isVip === true;
  const framesPerSlide = params.singleWinner ? 75 : 45;
  const totalSlides = topWorks.length + 1;
  const totalDurationSec = (totalSlides * framesPerSlide * 40) / 1000 + 0.5;

  const videoStream = canvas.captureStream(25);
  const music = isVip ? startVipMusicTrack(totalDurationSec) : { stream: null, stop: () => {} };

  const combinedStream = new MediaStream();
  videoStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));
  if (music.stream) {
    music.stream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 2_600_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  // Золотые искры для VIP-клипа
  const sparks = Array.from({ length: 34 }, (_, idx) => ({
    x: ((idx * 197) % W),
    y: ((idx * 313) % H),
    r: 2.5 + (idx % 4) * 1.4,
    speed: 1.5 + (idx % 5) * 0.7,
  }));

  const bgPrimary = isVip ? '#1a0b2e' : params.isKids ? '#fef3c7' : '#0f172a';
  const bgSecondary = isVip ? '#090d16' : params.isKids ? '#fde68a' : '#1e293b';
  const textMain = isVip ? '#ffffff' : params.isKids ? '#1c1917' : '#f8fafc';
  const accent = isVip ? '#fbbf24' : params.isKids ? '#d97706' : '#10b981';

  const drawFrame = (slideIdx: number, progress: number, globalTick: number) => {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, bgPrimary);
    grad.addColorStop(1, bgSecondary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    if (isVip) {
      // Золотая неоновая рамка по периметру
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, W - 36, H - 36);

      // Анимированные золотые искры
      for (const sp of sparks) {
        const sy = (sp.y - globalTick * sp.speed * 4 + H * 10) % H;
        const sx = sp.x + Math.sin(globalTick * 0.08 + sp.r) * 14;
        ctx.fillStyle = 'rgba(253, 224, 71, 0.75)';
        ctx.beginPath();
        ctx.arc(sx, sy, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText(
      (isVip ? '👑 VIP-ИТОГИ · ' : '') + 'ТУРНИР ТАЛАНТОВ · ВЫПУСК №' + params.gameNumber,
      W / 2,
      92
    );

    if (slideIdx === -1) {
      if (isVip) {
        ctx.font = '64px sans-serif';
        ctx.fillText('🏆', W / 2, H / 2 - 150);
      }
      ctx.fillStyle = textMain;
      ctx.font = 'bold 52px sans-serif';
      drawWrappedText(ctx, params.gameTheme || 'Творческий турнир', W / 2, H / 2 - 50, W - 100, 64, 4);

      ctx.fillStyle = accent;
      ctx.font = 'bold 30px sans-serif';
      const subLabel = params.singleWinner
        ? `Персональный триумф победителя`
        : `Победители выпуска (${topWorks.length})`;
      ctx.fillText(subLabel, W / 2, H / 2 + 190);

      if (params.communityTitle) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '24px sans-serif';
        ctx.fillText(params.communityTitle, W / 2, H / 2 + 245);
      }
      return;
    }

    const item = topWorks[slideIdx];
    const work = item.poem;
    const img = loadedImages[slideIdx];
    const parsed = parseGameTheme(work.body);
    const badgeText = item.place >= 1 && item.place <= 3 ? `${item.place} МЕСТО` : 'ПОБЕДИТЕЛЬ';

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 165, 138, 330, 58, 29);
    ctx.fill();
    ctx.fillStyle = isVip ? '#0f172a' : '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`${isVip ? '👑 ' : ''}${badgeText} · ❤️ ${item.likes}`, W / 2, 176);

    const zoom = 1 + progress * 0.06;
    if (img) {
      const boxW = W - 100;
      const boxH = 620;
      const scale = Math.min(boxW / img.width, boxH / img.height) * zoom;
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(50, 228, boxW, boxH, 26);
      ctx.clip();
      ctx.drawImage(img, (W - dw) / 2, 228 + (boxH - dh) / 2, dw, dh);
      ctx.restore();

      if (isVip) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(50, 228, boxW, boxH, 26);
        ctx.stroke();
      }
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
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText(displayAuthor, W / 2, afterTitleY + 28);
    }

    ctx.fillStyle = isVip ? '#fde68a' : params.isKids ? '#78716c' : '#94a3b8';
    ctx.font = '22px sans-serif';
    ctx.fillText(
      params.communityTitle ? `${params.communityTitle} · Турнир талантов ВК` : 'Участвуй и побеждай в «Турнире талантов» ВКонтакте',
      W / 2,
      H - 62
    );
  };

  recorder.start();
  let tick = 0;

  for (let s = -1; s < topWorks.length; s++) {
    for (let f = 0; f < framesPerSlide; f++) {
      drawFrame(s, f / framesPerSlide, tick++);
      const done = ((s + 1) * framesPerSlide + f) / (totalSlides * framesPerSlide);
      params.onProgress?.(Math.min(99, Math.round(done * 100)));
      await new Promise((r) => setTimeout(r, 40));
    }
  }

  return new Promise((resolve) => {
    recorder.onstop = () => {
      music.stop();
      params.onProgress?.(100);
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.stop();
  });
}
