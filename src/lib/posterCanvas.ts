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

// Автономный генератор QR-кода (Версия 4-L, 33x33 модуля, до 78 символов)
function buildQrMatrixV4(text: string): number[][] {
  const SIZE = 33;
  const DATA_CAP = 80;
  const EC_CAP = 20;

  const bytes: number[] = [];
  for (let i = 0; i < text.length && bytes.length < 76; i++) {
    bytes.push(text.charCodeAt(i) & 0xff);
  }

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let b = len - 1; b >= 0; b--) {
      bits.push((val >> b) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  pushBits(0, Math.min(4, DATA_CAP * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataCw.push(v);
  }
  const pads = [0xec, 0x11];
  let pIdx = 0;
  while (dataCw.length < DATA_CAP) {
    dataCw.push(pads[pIdx % 2]);
    pIdx++;
  }

  // Поле Галуа GF(256) для коррекции ошибок Рида-Соломона
  const exp = new Uint8Array(512);
  const log = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];

  const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : exp[log[a] + log[b]]);

  let gen =;
  for (let i = 0; i < EC_CAP; i++) {
    const next = new Array(gen.length + 1).fill(0);
    const root = exp[i];
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], root);
    }
    gen = next;
  }

  const msg = [...dataCw, ...new Array(EC_CAP).fill(0)];
  for (let i = 0; i < DATA_CAP; i++) {
    const coef = msg[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  const allCodewords = [...dataCw, ...msg.slice(DATA_CAP)];

  const grid: number[][] = Array.from({ length: SIZE }, () => new Array(SIZE).fill(-1));
  const reserved: boolean[][] = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));

  const placeFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) continue;
        const inBorder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isDark =
          inBorder &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        grid[r][c] = isDark ? 1 : 0;
        reserved[r][c] = true;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, SIZE - 7);
  placeFinder(SIZE - 7, 0);

  // Выравнивающий узор (26, 26)
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = 26 + dr;
      const c = 26 + dc;
      const isDark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
      grid[r][c] = isDark ? 1 : 0;
      reserved[r][c] = true;
    }
  }

  // Полосы синхронизации
  for (let i = 8; i < SIZE - 8; i++) {
    grid[6][i] = i % 2 === 0 ? 1 : 0;
    reserved[6][i] = true;
    grid[i][6] = i % 2 === 0 ? 1 : 0;
    reserved[i][6] = true;
  }

  // Форматная информация (Уровень L, Маска 0)
  const fmtBits =;
  const coords1: Array<[number, number]> = [, [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
, [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const coords2: Array<[number, number]> = [
    [SIZE - 1, 8], [SIZE - 2, 8], [SIZE - 3, 8], [SIZE - 4, 8], [SIZE - 5, 8], [SIZE - 6, 8], [SIZE - 7, 8],
    [8, SIZE - 8], [8, SIZE - 7], [8, SIZE - 6], [8, SIZE - 5], [8, SIZE - 4], [8, SIZE - 3], [8, SIZE - 2], [8, SIZE - 1],
  ];
  for (let i = 0; i < 15; i++) {
    const [r1, c1] = coords1[i];
    const [r2, c2] = coords2[i];
    grid[r1][c1] = fmtBits[i];
    reserved[r1][c1] = true;
    grid[r2][c2] = fmtBits[i];
    reserved[r2][c2] = true;
  }
  grid[SIZE - 8][8] = 1;
  reserved[SIZE - 8][8] = true;

  // Заполнение данными с маской 0: (r + c) % 2 === 0
  const bitStream: number[] = [];
  for (const cw of allCodewords) {
    for (let b = 7; b >= 0; b--) bitStream.push((cw >> b) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let col = SIZE - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < SIZE; step++) {
      const r = upward ? SIZE - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (!reserved[r][c]) {
          const rawBit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
          const masked = (r + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
          grid[r][c] = masked;
        }
      }
    }
    upward = !upward;
  }

  return grid;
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
  const qrMatrix = buildQrMatrixV4(contestUrl);

  const boxSize = 460;
  const boxX = (W - boxSize) / 2;
  const boxY = 930;

  ctx.fillStyle = '#ffffff';
  drawRoundRect(ctx, boxX, boxY, boxSize, boxSize, 36);
  ctx.fill();

  const modulesCount = qrMatrix.length;
  const qrInner = boxSize - 68;
  const cell = qrInner / modulesCount;
  const startX = boxX + 34;
  const startY = boxY + 34;

  ctx.fillStyle = '#0f172a';
  for (let r = 0; r < modulesCount; r++) {
    for (let c = 0; c < modulesCount; c++) {
      if (qrMatrix[r][c] === 1) {
        ctx.fillRect(
          Math.floor(startX + c * cell),
          Math.floor(startY + r * cell),
          Math.ceil(cell),
          Math.ceil(cell)
        );
      }
    }
  }

  ctx.fillStyle = textMain;
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText('Наведите камеру телефона на QR-код,', W / 2, 1470);
  ctx.fillText('чтобы участвовать или проголосовать!', W / 2, 1522);

  ctx.fillStyle = accent;
  ctx.font = '600 28px sans-serif';
  ctx.fillText('Именные дипломы А4 · Видеоклипы · Честное голосование', W / 2, 1620);

  return canvas.toDataURL('image/png');
}
