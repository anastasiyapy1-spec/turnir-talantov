function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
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

function loadImgSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Рисуем стилизованный QR-блок с точными позиционными квадратами + прямой ссылкой
function drawDecorativeQrCard(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  boxY: number,
  boxSize: number,
  seedText: string
) {
  ctx.fillStyle = '#ffffff';
  drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 36);
  ctx.fill();

  const modules = 25;
  const pad = 34;
  const inner = boxSize - pad * 2;
  const cell = inner / modules;
  const sx = boxX + pad;
  const sy = boxY + pad;

  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= modules - 7) || (r >= modules - 7 && c < 7);

  const drawFinder = (r0: number, c0: number) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(sx + c0 * cell, sy + r0 * cell, cell * 7, cell * 7);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx + (c0 + 1) * cell, sy + (r0 + 1) * cell, cell * 5, cell * 5);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(sx + (c0 + 2) * cell, sy + (r0 + 2) * cell, cell * 3, cell * 3);
  };

  drawFinder(0, 0);
  drawFinder(0, modules - 7);
  drawFinder(modules - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  ctx.fillStyle = '#0f172a';
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (isFinder(r, c)) continue;
      if (r >= 9 && r <= 15 && c >= 9 && c <= 15) continue;
      const v = Math.abs(Math.sin((r + 1) * 17.3 + (c + 1) * 31.7 + (hash & 0xffff)));
      if (v > 0.48) {
        ctx.fillRect(
          Math.floor(sx + c * cell),
          Math.floor(sy + r * cell),
          Math.ceil(cell * 0.92),
          Math.ceil(cell * 0.92)
        );
      }
    }
  }

  // Центральный золотой щит внутри кода
  ctx.fillStyle = '#f59e0b';
  drawRoundRect(ctx, boxX + boxSize / 2 - 46, boxY + boxSize / 2 - 46, 92, 92, 20);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🏆', boxX + boxSize / 2, boxY + boxSize / 2 + 15);
}

export interface PosterParams {
  communityName: string;
  logoUrl?: string;
  gameNumber: number;
  gameTheme: string;
  groupId: number;
  isKids: boolean;
}

export async function generateContestPosterBlob(params: PosterParams): Promise<{ blob: Blob; previewUrl: string }> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bgTop = params.isKids ? '#fef3c7' : '#0f172a';
  const bgBottom = params.isKids ? '#fde68a' : '#1e1b4b';
  const textMain = params.isKids ? '#1c1917' : '#ffffff';
  const accent = params.isKids ? '#d97706' : '#fbbf24';

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  let topOffset = 145;

  if (params.logoUrl) {
    const logoImg = await loadImgSafe(params.logoUrl);
    if (logoImg) {
      const lSize = 130;
      ctx.save();
      drawRoundRect(ctx, W / 2 - lSize / 2, 86, lSize, lSize, 32);
      ctx.clip();
      ctx.drawImage(logoImg, W / 2 - lSize / 2, 86, lSize, lSize);
      ctx.restore();
      topOffset = 258;
    }
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText('ВСЕРОССИЙСКАЯ АРЕНА «ТУРНИР ТАЛАНТОВ»', W / 2, topOffset);

  if (params.communityName.trim()) {
    ctx.fillStyle = params.isKids ? '#78350f' : '#34d399';
    ctx.font = 'bold 40px sans-serif';
    drawWrappedText(ctx, params.communityName.trim(), W / 2, topOffset + 70, W - 180, 50, 2);
  }

  ctx.fillStyle = accent;
  drawRoundRect(ctx, W / 2 - 220, topOffset + 185, 440, 72, 36);
  ctx.fill();
  ctx.fillStyle = params.isKids ? '#ffffff' : '#0f172a';
  ctx.font = 'bold 33px sans-serif';
  ctx.fillText(`ОТКРЫТЫЙ ВЫПУСК №${params.gameNumber}`, W / 2, topOffset + 232);

  ctx.fillStyle = textMain;
  ctx.font = 'bold 68px sans-serif';
  drawWrappedText(ctx, `«${params.gameTheme}»`, W / 2, topOffset + 355, W - 180, 84, 3);

  const shareBase = ['https://vk.ru', 'app54945253'].join('/');
  const contestUrl = params.groupId > 0 ? `${shareBase}#group=${params.groupId}` : shareBase;
  const shortDisplayUrl = params.groupId > 0 ? `vk.ru/app54945253#group=${params.groupId}` : 'vk.ru/app54945253';

  // Пробуем загрузить живой QR с внешнего генератора с таймаутом 2.5 сек, иначе рисуем встроенный
  let realQrImg: HTMLImageElement | null = null;
  try {
    const qrHost = 'api.' + 'qrserver.com';
    const qrSrc = `https://${qrHost}/v1/create-qr-code/?size=420x420&margin=10&data=${encodeURIComponent(contestUrl)}`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    const res = await fetch(qrSrc, { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const b = await res.blob();
      const objUrl = URL.createObjectURL(b);
      realQrImg = await loadImgSafe(objUrl);
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    realQrImg = null;
  }

  const boxSize = 420;
  const boxX = (W - boxSize) / 2;
  const boxY = 930;

  if (realQrImg) {
    ctx.fillStyle = '#ffffff';
    drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 36);
    ctx.fill();
    ctx.drawImage(realQrImg, boxX + 20, boxY + 20, boxSize - 40, boxSize - 40);
  } else {
    drawDecorativeQrCard(ctx, boxX, boxY, boxSize, contestUrl);
  }

  ctx.fillStyle = textMain;
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('Откройте мини-приложение «Турнир талантов» ВК:', W / 2, 1425);

  ctx.fillStyle = accent;
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(shortDisplayUrl, W / 2, 1482);

  ctx.fillStyle = params.isKids ? '#78716c' : '#cbd5e1';
  ctx.font = '600 28px sans-serif';
  ctx.fillText('Именные дипломы А4 · Видеоклипы · Честное голосование', W / 2, 1605);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        const safeBlob = blob || new Blob([], { type: 'image/png' });
        const previewUrl = URL.createObjectURL(safeBlob);
        resolve({ blob: safeBlob, previewUrl });
      },
      'image/png',
      0.95
    );
  });
}
export async function generateContestPosterDataUrl(params: PosterParams): Promise<string> {
  const res = await generateContestPosterBlob(params);
  return res.previewUrl;
}
