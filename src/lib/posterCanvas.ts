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

function loadQrAsDataUrl(targetUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const qrHost = 'api.' + 'qrserver.com';
    const src = `https://${qrHost}/v1/create-qr-code/?size=420x420&margin=12&data=${encodeURIComponent(targetUrl)}`;

    fetch(src)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      })
      .catch(() => resolve(null));
  });
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface PosterParams {
  communityName: string;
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

  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('ВСЕРОССИЙСКАЯ АРЕНА «ТУРНИР ТАЛАНТОВ»', W / 2, 150);

  if (params.communityName.trim()) {
    ctx.fillStyle = params.isKids ? '#78350f' : '#34d399';
    ctx.font = 'bold 42px sans-serif';
    drawWrappedText(ctx, params.communityName.trim(), W / 2, 230, W - 180, 52, 2);
  }

  ctx.fillStyle = accent;
  drawRoundRect(ctx, W / 2 - 220, 340, 440, 74, 37);
  ctx.fill();
  ctx.fillStyle = params.isKids ? '#ffffff' : '#0f172a';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`ОТКРЫТЫЙ ВЫПУСК №${params.gameNumber}`, W / 2, 389);

  ctx.fillStyle = textMain;
  ctx.font = 'bold 72px sans-serif';
  drawWrappedText(ctx, `«${params.gameTheme}»`, W / 2, 520, W - 180, 88, 4);

  const shareBase = ['https://vk.ru', 'app54945253'].join('/');
  const contestUrl = params.groupId > 0 ? `${shareBase}#group=${params.groupId}` : shareBase;
  const shortDisplayUrl = params.groupId > 0 ? `vk.ru/app54945253#group=${params.groupId}` : 'vk.ru/app54945253';

  const qrDataUrl = await loadQrAsDataUrl(contestUrl);
  const qrImg = qrDataUrl ? await loadImg(qrDataUrl) : null;

  if (qrImg) {
    const boxSize = 460;
    const boxX = (W - boxSize) / 2;
    const boxY = 910;

    ctx.fillStyle = '#ffffff';
    drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 36);
    ctx.fill();
    ctx.drawImage(qrImg, boxX + 20, boxY + 20, boxSize - 40, boxSize - 40);

    ctx.fillStyle = textMain;
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText('Наведите камеру телефона на QR-код,', W / 2, 1450);
    ctx.fillText('чтобы участвовать или проголосовать!', W / 2, 1502);
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    drawRoundRect(ctx, 160, 1020, W - 320, 220, 32);
    ctx.fill();

    ctx.fillStyle = textMain;
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText('Откройте мини-приложение ВКонтакте:', W / 2, 1105);
    ctx.fillStyle = accent;
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(shortDisplayUrl, W / 2, 1175);
  }

  ctx.fillStyle = accent;
  ctx.font = '600 28px sans-serif';
  ctx.fillText('Именные дипломы А4 · Видеоклипы · Честное голосование', W / 2, 1620);

  return canvas.toDataURL('image/png');
}
