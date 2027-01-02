import QRCode from 'qrcode';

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

export interface PosterParams {
  communityName: string;
  logoUrl?: string;
  themeImageUrl?: string;
  deadlineLabel?: string;
  gameNumber: number;
  gameTheme: string;
  groupId: number;
  isKids: boolean;
}

export async function generateContestPosterDataUrl(params: PosterParams): Promise<string> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas недоступен');

  // Белоснежный фон для экономии картриджа при печати на принтере
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Лёгкие воздушные 3D-блики по углам
  const glow1 = ctx.createRadialGradient(200, 220, 20, 200, 220, 460);
  glow1.addColorStop(0, params.isKids ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.14)');
  glow1.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W - 200, H - 260, 20, W - 200, H - 260, 480);
  glow2.addColorStop(0, params.isKids ? 'rgba(236, 72, 153, 0.14)' : 'rgba(99, 102, 241, 0.14)');
  glow2.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Объёмная белая 3D-карточка с мягкой тенью и цветным градиентным контуром
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#ffffff';
  drawRoundRect(ctx, 56, 56, W - 112, H - 112, 48);
  ctx.fill();
  ctx.restore();

  const borderGrad = ctx.createLinearGradient(56, 56, W - 56, H - 56);
  borderGrad.addColorStop(0, '#10b981');
  borderGrad.addColorStop(0.5, '#f59e0b');
  borderGrad.addColorStop(1, '#6366f1');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 6;
  drawRoundRect(ctx, 56, 56, W - 112, H - 112, 48);
  ctx.stroke();

  let cursorY = 145;

  if (params.logoUrl) {
    const logoImg = await loadImgSafe(params.logoUrl);
    if (logoImg) {
      const lSize = 126;
      ctx.save();
      drawRoundRect(ctx, W / 2 - lSize / 2, 92, lSize, lSize, 32);
      ctx.clip();
      ctx.drawImage(logoImg, W / 2 - lSize / 2, 92, lSize, lSize);
      ctx.restore();
      cursorY = 262;
    }
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('ВСЕРОССИЙСКАЯ АРЕНА «ТУРНИР ТАЛАНТОВ»', W / 2, cursorY);
  cursorY += 68;

  const rawComm = params.communityName.trim();
  const cleanCommunity = /^клуб\s*\/\s*группа\s*№/i.test(rawComm) ? '' : rawComm;
  if (cleanCommunity) {
    ctx.fillStyle = '#059669';
    ctx.font = 'bold 46px sans-serif';
    cursorY = drawWrappedText(ctx, cleanCommunity, W / 2, cursorY, W - 200, 56, 2) + 28;
  }

  // Объёмный золотой 3D-бейдж «ВЫПУСК №...»
  const badgeW = 340;
  const badgeH = 68;
  const badgeX = W / 2 - badgeW / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(245, 158, 11, 0.35)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  const badgeGrad = ctx.createLinearGradient(badgeX, cursorY, badgeX, cursorY + badgeH);
  badgeGrad.addColorStop(0, '#fef08a');
  badgeGrad.addColorStop(0.5, '#fbbf24');
  badgeGrad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = badgeGrad;
  drawRoundRect(ctx, badgeX, cursorY, badgeW, badgeH, 34);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 32px sans-serif';
  ctx.fillText(`ВЫПУСК №${params.gameNumber}`, W / 2, cursorY + 45);
  cursorY += 135;

  // Тема конкурса — без лишних наружных кавычек
  const rawTheme = params.gameTheme.trim().replace(/^[«"]+|[»"]+$/g, '');
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 68px sans-serif';
  cursorY = drawWrappedText(ctx, rawTheme, W / 2, cursorY, W - 180, 82, 3) + 18;

  ctx.fillStyle = '#334155';
  ctx.font = '600 30px sans-serif';
  ctx.fillText('Участвуйте со своей работой или голосуйте за лучших!', W / 2, cursorY + 12);
  cursorY += 54;

  if (params.deadlineLabel) {
    ctx.fillStyle = '#d97706';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(params.deadlineLabel, W / 2, cursorY + 8);
  }

  const shareBase = ['https://vk.ru', 'app54945253'].join('/');
  const contestUrl = params.groupId > 0 ? `${shareBase}#group=${params.groupId}` : shareBase;
  const shortDisplayUrl = params.groupId > 0 ? `vk.ru/app54945253#group=${params.groupId}` : 'vk.ru/app54945253';

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, contestUrl, {
    width: 390,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });

  const boxSize = 430;
  const boxX = (W - boxSize) / 2;
  const boxY = 955;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#ffffff';
  drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 36);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 36);
  ctx.stroke();

  ctx.drawImage(qrCanvas, boxX + 20, boxY + 20, boxSize - 40, boxSize - 40);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('Откройте «Турнир талантов»:', W / 2, 1455);

  ctx.fillStyle = '#059669';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(shortDisplayUrl, W / 2, 1512);

  ctx.fillStyle = '#d97706';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('Честное голосование · Именные дипломы А4 · Видеоклипы', W / 2, 1625);

  return canvas.toDataURL('image/png');
}
