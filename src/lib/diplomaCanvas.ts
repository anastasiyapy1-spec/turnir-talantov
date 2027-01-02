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

// Фирменный 3D-герб «Всероссийской арены „Турнир талантов“» по умолчанию
function drawDefaultArenaEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(245, 158, 11, 0.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;

  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  grad.addColorStop(0, '#fde047');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(1, '#b45309');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `bold ${Math.round(r * 0.9)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('🏆', cx, cy + Math.round(r * 0.32));
}

// Официальная синяя круглая печать + каллиграфическая подпись оргкомитета
function drawOfficialBlueStamp(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-8 * Math.PI) / 180);

  const blue = '#1d4ed8';
  ctx.strokeStyle = blue;
  ctx.fillStyle = blue;
  ctx.globalAlpha = 0.82;

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 76, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('★ ВСЕРОССИЙСКАЯ АРЕНА ★', 0, -58);
  ctx.fillText('ТУРНИР ТАЛАНТОВ', 0, 66);

  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('ОФИЦИАЛЬНО', 0, -6);
  ctx.font = '600 11px sans-serif';
  ctx.fillText('ПОДТВЕРЖДЕНО', 0, 14);

  // Каллиграфический росчерк оргкомитета поверх печати
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-55, 25);
  ctx.bezierCurveTo(-25, -25, -5, 35, 18, -12);
  ctx.bezierCurveTo(32, -32, 42, 18, 68, -4);
  ctx.stroke();

  ctx.restore();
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
    ctx.globalAlpha = 0.5;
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
  const isAdult = !params.isKids && !customBgImg;

  if (customBgImg) {
    ctx.drawImage(customBgImg, 0, 0, W, H);
  } else if (params.isKids) {
    // Светлый праздничный 3D-дизайн для детских и семейных конкурсов
    const kGrad = ctx.createLinearGradient(0, 0, W, H);
    kGrad.addColorStop(0, '#fffbeb');
    kGrad.addColorStop(1, '#fef3c7');
    ctx.fillStyle = kGrad;
    ctx.fillRect(0, 0, W, H);
    drawKidsDecorations(ctx, W, H);

    ctx.strokeStyle = params.borderHex;
    ctx.lineWidth = 10;
    drawRoundRect(ctx, 56, 56, W - 112, H - 112, 42);
    ctx.stroke();
  } else {
    // Ультрасовременный объёмный 3D-дизайн для взрослых конкурсов
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#090d16');
    bgGrad.addColorStop(0.5, '#131c31');
    bgGrad.addColorStop(1, '#090d16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Неоновое световое пятно (3D Glow)
    const glow1 = ctx.createRadialGradient(260, 320, 20, 260, 320, 520);
    glow1.addColorStop(0, 'rgba(245, 158, 11, 0.24)');
    glow1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(W - 240, H - 340, 20, W - 240, H - 340, 520);
    glow2.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
    glow2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    // Объёмная 3D-карточка диплома с тенью и золотым световым контуром
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
    ctx.shadowBlur = 50;
    ctx.shadowOffsetY = 22;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    drawRoundRect(ctx, 56, 56, W - 112, H - 112, 46);
    ctx.fill();
    ctx.restore();

    const borderGrad = ctx.createLinearGradient(56, 56, W - 56, H - 56);
    borderGrad.addColorStop(0, '#fde047');
    borderGrad.addColorStop(0.5, '#34d399');
    borderGrad.addColorStop(1, '#f59e0b');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 5;
    drawRoundRect(ctx, 56, 56, W - 112, H - 112, 46);
    ctx.stroke();
  }

  // Логотип площадки или фирменный герб Всероссийской арены по умолчанию
  let topY = 235;
  if (params.logoDataUrl) {
    const logoImg = await loadImageSafe(params.logoDataUrl);
    if (logoImg) {
      const scale = Math.min(116 / logoImg.width, 116 / logoImg.height);
      const lw = logoImg.width * scale;
      const lh = logoImg.height * scale;
      ctx.drawImage(logoImg, (W - lw) / 2, 108, lw, lh);
      topY = 108 + lh + 48;
    } else {
      drawDefaultArenaEmblem(ctx, W / 2, 152, 54);
    }
  } else if (!customBgImg) {
    drawDefaultArenaEmblem(ctx, W / 2, 152, 54);
  }

  ctx.textAlign = 'center';
  const rawComName = (params.communityName || '').trim();
  const isFallbackComName = /^клуб\s*\/\s*группа\s*№/i.test(rawComName);

  if (!customBgImg) {
    if (rawComName && !isFallbackComName) {
      ctx.fillStyle = isAdult ? '#34d399' : '#292524';
      ctx.font = 'bold 34px sans-serif';
      const afterOrgY = wrapCanvasText(ctx, rawComName.toUpperCase(), W / 2, topY, W - 260, 44);
      ctx.fillStyle = isAdult ? '#94a3b8' : '#78716c';
      ctx.font = '600 22px sans-serif';
      ctx.fillText('Всероссийская арена «Турнир талантов»', W / 2, afterOrgY + 8);
    } else {
      ctx.fillStyle = isAdult ? '#fbbf24' : '#57534e';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('Всероссийская арена «Турнир талантов»', W / 2, topY + 14);
    }
  }

  // Заголовок документа (ДИПЛОМ / ГРАМОТА / БЛАГОДАРНОСТЬ)
  const headingText = (params.customHeading || 'ДИПЛОМ').trim();
  ctx.fillStyle = isAdult ? '#ffffff' : '#1c1917';
  ctx.font = headingText.length > 8 ? '900 66px sans-serif' : '900 92px sans-serif';
  ctx.fillText(headingText, W / 2, 475);

  ctx.fillStyle = isAdult ? '#cbd5e1' : '#57534e';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(params.isKids ? 'ПОБЕДИТЕЛЯ ТВОРЧЕСКОГО КОНКУРСА' : 'ЛАУРЕАТА ТВОРЧЕСКОГО КОНКУРСА', W / 2, 530);

  // Объёмная 3D-плашка с призовым местом / статусом участника
  const badgeW = 380;
  const badgeH = 76;
  const badgeX = (W - badgeW) / 2;
  const badgeY = 590;

  if (isAdult) {
    ctx.save();
    ctx.shadowColor = 'rgba(245, 158, 11, 0.5)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX, badgeY + badgeH);
    bGrad.addColorStop(0, '#fde047');
    bGrad.addColorStop(0.5, '#fbbf24');
    bGrad.addColorStop(1, '#d97706');
    ctx.fillStyle = bGrad;
    drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 38);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#090d16';
    ctx.font = '900 34px sans-serif';
    ctx.fillText(params.romanPlace, W / 2, badgeY + 50);
  } else {
    ctx.fillStyle = params.accentHex;
    drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 38);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = params.borderHex;
    ctx.stroke();

    ctx.fillStyle = params.borderHex;
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(params.romanPlace, W / 2, badgeY + 50);
  }

  ctx.fillStyle = isAdult ? '#94a3b8' : '#57534e';
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillText('Награждается', W / 2, 770);

  ctx.fillStyle = isAdult ? '#fde047' : '#064e3b';
  ctx.font = 'bold 58px Georgia, serif';
  const afterAuthorY = wrapCanvasText(ctx, params.authorName, W / 2, 855, W - 240, 68);

  ctx.strokeStyle = isAdult ? 'rgba(255, 255, 255, 0.2)' : '#d6d3d1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, afterAuthorY - 40);
  ctx.lineTo(W - 220, afterAuthorY - 40);
  ctx.stroke();

  // Название работы и наименование конкурса — строго на разных строках, без номера выпуска
  ctx.fillStyle = isAdult ? '#f1f5f9' : '#44403c';
  ctx.font = '32px sans-serif';

  const rawTitle = (params.workTitle || '').trim();
  const isAutoTitle = /^произведение\s*№/i.test(rawTitle) || /^работа\s*№/i.test(rawTitle);
  const cleanTheme = (params.gameTheme || '').trim();

  let descY = afterAuthorY + 42;
  if (rawTitle && !isAutoTitle) {
    descY = wrapCanvasText(ctx, `за работу ${rawTitle}`, W / 2, descY, W - 240, 46);
  } else {
    descY = wrapCanvasText(ctx, 'за активное участие и яркую творческую работу', W / 2, descY, W - 240, 46);
  }

  if (cleanTheme) {
    ctx.fillStyle = isAdult ? '#34d399' : '#292524';
    ctx.font = 'bold 32px sans-serif';
    wrapCanvasText(ctx, `в конкурсе ${cleanTheme}`, W / 2, descY + 8, W - 240, 46);
  }

  // Подвал диплома: слева синяя гербовая печать + росчерк М. Троянуца, справа автодата итогов
  const footerY = H - 205;

  if (!customBgImg && !params.logoDataUrl) {
    drawOfficialBlueStamp(ctx, 325, footerY - 38);
  }

  ctx.strokeStyle = isAdult ? 'rgba(255, 255, 255, 0.35)' : '#a8a29e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, footerY);
  ctx.lineTo(510, footerY);
  ctx.moveTo(W - 510, footerY);
  ctx.lineTo(W - 140, footerY);
  ctx.stroke();

  // Автодата подведения итогов над правой линией
  if (params.dateStr) {
    ctx.fillStyle = isAdult ? '#ffffff' : '#1c1917';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(params.dateStr, W - 325, footerY - 14);
  }

  ctx.fillStyle = isAdult ? '#94a3b8' : '#78716c';
  ctx.font = '20px sans-serif';
  ctx.fillText(
    params.isKids ? 'Оргкомитет / Воспитатель' : 'Оргкомитет арены',
    325,
    footerY + 34
  );
  ctx.fillText('Дата подведения итогов', W - 325, footerY + 34);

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
    const base64 = c.toDataURL('image/jpeg', 0.92).split(',')[1] || '';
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
