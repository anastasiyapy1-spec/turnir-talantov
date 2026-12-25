export async function renderDiplomaDataUrl(params: DiplomaRenderParams): Promise<string> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = params.isKids ? '#fffbeb' : '#fffdf9';
  ctx.fillRect(0, 0, W, H);

  if (params.isKids) {
    drawKidsDecorations(ctx, W, H);
  }

  ctx.strokeStyle = params.borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(56, 56, W - 112, H - 112);

  ctx.lineWidth = 3;
  ctx.strokeRect(78, 78, W - 156, H - 156);

  let topY = 165;
  if (params.logoDataUrl) {
    const logoImg = await loadImageSafe(params.logoDataUrl);
    if (logoImg) {
      const maxLogo = 110;
      const scale = Math.min(maxLogo / logoImg.width, maxLogo / logoImg.height);
      const lw = logoImg.width * scale;
      const lh = logoImg.height * scale;
      ctx.drawImage(logoImg, (W - lw) / 2, 115, lw, lh);
      topY = 115 + lh + 48;
    }
  }

  ctx.textAlign = 'center';

  const rawComName = (params.communityName || '').trim();
  const isFallbackComName = /^клуб\s*\/\s*группа\s*№/i.test(rawComName);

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

  ctx.fillStyle = '#1c1917';
  ctx.font = 'bold 94px Georgia, serif';
  ctx.fillText('ДИПЛОМ', W / 2, 480);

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
      descText = cleanTheme
        ? `за работу ${rawTitle} в рамках конкурса ${cleanTheme}`
        : `за работу ${rawTitle} в рамках творческого конкурса`;
    } else {
      descText = cleanTheme
        ? `за участие в творческом конкурсе ${cleanTheme}`
        : 'за активное участие и победу в творческом конкурсе';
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
    const jpegUrl = c.toDataURL('image/jpeg', 0.92);
    const base64 = jpegUrl.split(',')[1] || '';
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
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks, { type: 'application/pdf' });
}
