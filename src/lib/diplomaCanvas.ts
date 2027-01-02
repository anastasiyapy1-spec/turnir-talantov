export interface DiplomaRenderParams {
  communityName: string;
  organizerName: string;
  logoDataUrl?: string | null;
  customTemplateUrl?: string | null;
  customHeading?: string;
  isKids: boolean;
  romanPlace: string;
  borderHex: string;
  accentHex: string;
  authorName: string;
  workTitle: string;
  gameNum: string;
  gameTheme: string;
  dateStr: string;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let currY = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    if (ctx.measureText(testLine).width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, currY);
      line = words[n] + ' ';
      currY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, currY);
  return currY + lineHeight;
}

function drawKidsDecorations(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const stars = [
    { x: 155, y: 165, r: 22, color: '#fbbf24' },
    { x: W - 155, y: 165, r: 22, color: '#34d399' },
    { x: 145, y: 690, r: 16, color: '#60a5fa' },
    { x: W - 145, y: 690, r: 16, color: '#f472b6' },
    { x: 165, y: 1220, r: 20, color: '#a78bfa' },
    { x: W - 165, y: 1220, r: 20, color: '#fb923c' },
  ];
  for (const s of stars) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = s.color;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      ctx.lineTo(Math.cos(((18 + i * 72) * Math.PI) / 180) * s.r, -Math.sin(((18 + i * 72) * Math.PI) / 180) * s.r);
      ctx.lineTo(
        Math.cos(((54 + i * 72) * Math.PI) / 180) * (s.r * 0.45),
        -Math.sin(((54 + i * 72) * Math.PI) / 180) * (s.r * 0.45)
      );
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  for (const cx of [210, W - 210]) {
    ctx.save();
    ctx.translate(cx, 260);
    ctx.scale(0.9, 0.9);
    ctx.fillStyle = '#bae6fd';
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(-25, 10, 22, 0, Math.PI * 2);
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.arc(28, 10, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(185, H - 360);
  ctx.rotate((-32 * Math.PI) / 180);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-10, -45, 20, 75);
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.moveTo(-10, -45);
  ctx.lineTo(0, -68);
  ctx.lineTo(10, -45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(-4, -59);
  ctx.lineTo(0, -68);
  ctx.lineTo(4, -59);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(-10, 30, 20, 12);
  ctx.restore();

  ctx.save();
  ctx.translate(W - 185, H - 360);
  ctx.rotate((32 * Math.PI) / 180);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(-6, -35, 12, 75);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-8, -48, 16, 13);
  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.moveTo(-8, -48);
  ctx.quadraticCurveTo(-12, -68, 0, -76);
  ctx.quadraticCurveTo(12, -68, 8, -48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(155, 960);
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 28, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (const d of [
    { dx: -16, dy: -8, c: '#ef4444' },
    { dx: 0, dy: -14, c: '#3b82f6' },
    { dx: 16, dy: -6, c: '#10b981' },
    { dx: 12, dy: 10, c: '#f59e0b' },
  ]) {
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.dx, d.dy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
export async function renderDiplomaDataUrl(params: DiplomaRenderParams): Promise<string> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const customBgImg = params.customTemplateUrl ? await loadImageSafe(params.customTemplateUrl) : null;

  if (customBgImg) {
    ctx.drawImage(customBgImg, 0, 0, W, H);
  } else {
    ctx.fillStyle = params.isKids ? '#fffbeb' : '#fffdf9';
    ctx.fillRect(0, 0, W, H);
    if (params.isKids) drawKidsDecorations(ctx, W, H);

    ctx.strokeStyle = params.borderHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(56, 56, W - 112, H - 112);
    ctx.lineWidth = 3;
    ctx.strokeRect(78, 78, W - 156, H - 156);
  }

  let topY = 165;
  if (params.logoDataUrl) {
    const logoImg = await loadImageSafe(params.logoDataUrl);
    if (logoImg) {
      const scale = Math.min(110 / logoImg.width, 110 / logoImg.height);
      const lw = logoImg.width * scale;
      const lh = logoImg.height * scale;
      ctx.drawImage(logoImg, (W - lw) / 2, 115, lw, lh);
      topY = 115 + lh + 48;
    }
  }

  ctx.textAlign = 'center';
  const rawComName = (params.communityName || '').trim();
  const isFallbackComName = /^клуб\s*\/\s*группа\s*№/i.test(rawComName);

  if (!customBgImg) {
    if (rawComName && !isFallbackComName) {
      ctx.fillStyle = '#292524';
      ctx.font = 'bold 34px Georgia, serif';
      const afterOrgY = wrapCanvasText(ctx, rawComName.toUpperCase(), W / 2, topY, W - 260, 44);
      ctx.fillStyle = '#78716c';
      ctx.font = '21px sans-serif';
      ctx.fillText('Платформа творческих конкурсов «Турнир талантов»', W / 2, afterOrgY + 10);
    } else {
      ctx.fillStyle = '#57534e';
      ctx.font = '600 24px sans-serif';
      ctx.fillText('Платформа творческих конкурсов «Турнир талантов»', W / 2, topY + 16);
    }
  }

  const headingText = (params.customHeading || 'ДИПЛОМ').trim();
  ctx.fillStyle = '#1c1917';
  ctx.font = headingText.length > 8 ? 'bold 68px Georgia, serif' : 'bold 94px Georgia, serif';
  ctx.fillText(headingText, W / 2, 480);

  ctx.fillStyle = '#57534e';
  ctx.font = '600 27px sans-serif';
  ctx.fillText(params.isKids ? 'ПОБЕДИТЕЛЯ ТВОРЧЕСКОГО КОНКУРСА' : 'ЛАУРЕАТА КОНКУРСА', W / 2, 535);

  const badgeW = 360;
  const badgeH = 74;
  const badgeX = (W - badgeW) / 2;
  const badgeY = 600;
  ctx.fillStyle = params.accentHex;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 37);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = params.borderHex;
  ctx.stroke();

  ctx.fillStyle = params.borderHex;
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(params.romanPlace, W / 2, badgeY + 49);

  ctx.fillStyle = '#57534e';
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillText('Награждается', W / 2, 780);

  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 58px Georgia, serif';
  const afterAuthorY = wrapCanvasText(ctx, params.authorName, W / 2, 865, W - 240, 68);

  ctx.strokeStyle = '#d6d3d1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, afterAuthorY - 42);
  ctx.lineTo(W - 220, afterAuthorY - 42);
  ctx.stroke();

  ctx.fillStyle = '#44403c';
  ctx.font = '31px Georgia, serif';
  let descText = '';
  if (params.isKids) {
    const rawTitle = (params.workTitle || '').trim();
    const isAutoTitle = /^произведение\s*№/i.test(rawTitle) || /^работа\s*№/i.test(rawTitle);
    const cleanTheme = (params.gameTheme || '').trim();
    if (rawTitle && !isAutoTitle) {
      descText = cleanTheme ? `за работу ${rawTitle} в рамках конкурса ${cleanTheme}` : `за работу ${rawTitle} в рамках творческого конкурса`;
    } else {
      descText = cleanTheme ? `за участие в творческом конкурсе ${cleanTheme}` : 'за активное участие и победу в творческом конкурсе';
    }
  } else {
    descText = `за работу ${params.workTitle} в рамках конкурса ${params.gameNum}${params.gameTheme ? ` на тему ${params.gameTheme}` : ''}`;
  }
  wrapCanvasText(ctx, descText, W / 2, afterAuthorY + 45, W - 260, 48);

  const footerY = H - 210;
  ctx.strokeStyle = '#a8a29e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, footerY);
  ctx.lineTo(510, footerY);
  ctx.moveTo(W - 510, footerY);
  ctx.lineTo(W - 140, footerY);
  ctx.stroke();

  ctx.fillStyle = '#78716c';
  ctx.font = '20px sans-serif';
  ctx.fillText(params.isKids ? 'Подпись организатора / воспитателя' : 'Организатор конкурса', 325, footerY + 34);
  ctx.fillText('Дата', W - 325, footerY + 34);

  return canvas.toDataURL('image/png');
}

export async function buildDiplomasPdfBlob(dataUrls: string[]): Promise<Blob> {
  const jpegPages: { bytes: Uint8Array; w: number; h: number }[] = [];
  for (const url of dataUrls) {
    const img = await loadImageSafe(url);
    if (!img) continue;
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    const base64 = (c.toDataURL('image/jpeg', 0.92).split(',')[1] || '');
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    jpegPages.push({ bytes, w: img.width, h: img.height });
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [];

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr('%PDF-1.4\n');
  const n = jpegPages.length;
  const totalObjs = 2 + n * 3;

  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const kidsRefs = jpegPages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  offsets[2] = offset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${n} >>\nendobj\n`);

  const pageW = 595.28;
  const pageH = 841.89;

  for (let i = 0; i < n; i++) {
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imgObj = 5 + i * 3;
    const p = jpegPages[i];

    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im${i} ${imgObj} 0 R >> >> /MediaBox [ 0 0 ${pageW} ${pageH} ] /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    const streamStr = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im${i} Do\nQ\n`;
    offsets[contentObj] = offset;
    pushStr(`${contentObj} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`);

    offsets[imgObj] = offset;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`
    );
    pushBytes(p.bytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks, { type: 'application/pdf' });
}
