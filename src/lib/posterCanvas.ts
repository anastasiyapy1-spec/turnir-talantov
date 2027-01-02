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

  // 1. Ультрасовременный глубокий 3D-фон с неоновым свечением
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  if (params.isKids) {
    bgGrad.addColorStop(0, '#1e1b4b'); // Глубокий индиго
    bgGrad.addColorStop(0.5, '#312e81');
    bgGrad.addColorStop(1, '#0f172a');
  } else {
    bgGrad.addColorStop(0, '#090d16');
    bgGrad.addColorStop(0.5, '#131c31');
    bgGrad.addColorStop(1, '#090d16');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Световые неоновые сферы на фоне (3D Glow)
  const glow1 = ctx.createRadialGradient(220, 260, 20, 220, 260, 480);
  glow1.addColorStop(0, params.isKids ? 'rgba(245, 158, 11, 0.32)' : 'rgba(16, 185, 129, 0.28)');
  glow1.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W - 200, H - 320, 20, W - 200, H - 320, 520);
  glow2.addColorStop(0, params.isKids ? 'rgba(236, 72, 153, 0.28)' : 'rgba(139, 92, 246, 0.32)');
  glow2.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Объёмная стеклянная подложка (3D Glass Card)
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  drawRoundRect(ctx, 56, 56, W - 112, H - 112, 48);
  ctx.fill();
  ctx.restore();

  // Световой блик по контуру 3D-карточки
  const borderGrad = ctx.createLinearGradient(56, 56, W - 56, H - 56);
  borderGrad.addColorStop(0, 'rgba(251, 191, 36, 0.75)');
  borderGrad.addColorStop(0.5, 'rgba(52, 211, 153, 0.45)');
  borderGrad.addColorStop(1, 'rgba(168, 85, 247, 0.75)');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 4;
  drawRoundRect(ctx, 56, 56, W - 112, H - 112, 48);
  ctx.stroke();

  let cursorY = 145;

  // Логотип площадки (если загружен)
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

  // Верхний надзаголовок платформы
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('ВСЕРОССИЙСКАЯ АРЕНА «ТУРНИР ТАЛАНТОВ»', W / 2, cursorY);
  cursorY += 68;

  // Название площадки / клуба (крупно и объёмно)
  const rawComm = params.communityName.trim();
  const cleanCommunity = /^клуб\s*\/\s*группа\s*№/i.test(rawComm) ? '' : rawComm;
  if (cleanCommunity) {
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 46px sans-serif';
    cursorY = drawWrappedText(ctx, rawTheme, W / 2, cursorY, W - 180, 82, 3) + 18;
  }

  // Объёмный золотой 3D-бейдж «ВЫПУСК №...» (без слова Открытый)
  const badgeW = 340;
  const badgeH = 68;
  const badgeX = W / 2 - badgeW / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(245, 158, 11, 0.5)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  const badgeGrad = ctx.createLinearGradient(badgeX, cursorY, badgeX, cursorY + badgeH);
  badgeGrad.addColorStop(0, '#fde047');
  badgeGrad.addColorStop(0.5, '#fbbf24');
  badgeGrad.addColorStop(1, '#d97706');
  ctx.fillStyle = badgeGrad;
  drawRoundRect(ctx, badgeX, cursorY, badgeW, badgeH, 34);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#090d16';
  ctx.font = '900 32px sans-serif';
  ctx.fillText(`ВЫПУСК №${params.gameNumber}`, W / 2, cursorY + 45);
  cursorY += 135;

  // Тема конкурса (убираем лишние внешние кавычки, если они уже есть)
  const rawTheme = params.gameTheme.trim().replace(/^[«"]+|[»"]+$/g, '');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 68px sans-serif';
  cursorY = drawWrappedText(ctx, `«${rawTheme}»`, W / 2, cursorY, W - 180, 82, 3) + 18;

  // Призыв к действию и сроки
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 30px sans-serif';
  ctx.fillText('Участвуйте со своей работой или голосуйте за лучших!', W / 2, cursorY + 12);
  cursorY += 54;

  if (params.deadlineLabel) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(params.deadlineLabel, W / 2, cursorY + 8);
  }

  // Настоящий 100% сканируемый QR-код
  const shareBase = ['https://vk.ru', 'app54945253'].join('/');
  const contestUrl = params.groupId > 0 ? `${shareBase}#group=${params.groupId}` : shareBase;
  const shortDisplayUrl = params.groupId > 0 ? `vk.ru/app54945253#group=${params.groupId}` : 'vk.ru/app54945253';

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, contestUrl, {
    width: 390,
    margin: 2,
    color: { dark: '#090d16', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });

  const boxSize = 430;
  const boxX = (W - boxSize) / 2;
  const boxY = 955;

  ctx.save();
  ctx.shadowColor = 'rgba(16, 185, 129, 0.45)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#ffffff';
  drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 36);
  ctx.fill();
  ctx.restore();

  ctx.drawImage(qrCanvas, boxX + 20, boxY + 20, boxSize - 40, boxSize - 40);

  // Подпись под QR-кодом по твоему тексту
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('Откройте «Турнир талантов»:', W / 2, 1455);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(shortDisplayUrl, W / 2, 1512);

  // Нижний слоган в правильном порядке
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('Честное голосование · Именные дипломы А4 · Видеоклипы', W / 2, 1625);

  return canvas.toDataURL('image/png');
}
