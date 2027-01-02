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
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const glow1 = ctx.createRadialGradient(180, 200, 10, 180, 200, 420);
    glow1.addColorStop(0, params.isKids ? 'rgba(251, 191, 36, 0.14)' : 'rgba(16, 185, 129, 0.10)');
    glow1.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(W - 180, H - 220, 10, W - 180, H - 220, 440);
    glow2.addColorStop(0, params.isKids ? 'rgba(244, 114, 182, 0.12)' : 'rgba(245, 158, 11, 0.12)');
    glow2.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    if (params.isKids) {
      drawKidsDecorations(ctx, W, H);
    }

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = '#ffffff';
    drawRoundRect(ctx, 64, 64, W - 128, H - 128, 44);
    ctx.fill();
    ctx.restore();

    const borderGrad = ctx.createLinearGradient(64, 64, W - 64, H - 64);
    if (params.isKids) {
      borderGrad.addColorStop(0, '#f59e0b');
      borderGrad.addColorStop(0.5, '#ec4899');
      borderGrad.addColorStop(1, '#10b981');
    } else {
      borderGrad.addColorStop(0, '#059669');
      borderGrad.addColorStop(0.5, '#d97706');
      borderGrad.addColorStop(1, '#0284c7');
    }
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 6;
    drawRoundRect(ctx, 64, 64, W - 128, H - 128, 44);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    drawRoundRect(ctx, 84, 84, W - 168, H - 168, 32);
    ctx.stroke();
  }

  let topY = 268;
  if (params.logoDataUrl) {
    const logoImg = await loadImageSafe(params.logoDataUrl);
    if (logoImg) {
      const scale = Math.min(116 / logoImg.width, 116 / logoImg.height);
      const lw = logoImg.width * scale;
      const lh = logoImg.height * scale;
      ctx.drawImage(logoImg, (W - lw) / 2, 108, lw, lh);
      topY = 108 + lh + 64;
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
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 34px sans-serif';
      const afterOrgY = wrapCanvasText(ctx, rawComName.toUpperCase(), W / 2, topY, W - 260, 44);
      ctx.fillStyle = '#059669';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('Всероссийская арена «Турнир талантов»', W / 2, afterOrgY + 12);
    } else {
      ctx.fillStyle = '#059669';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('Всероссийская арена «Турнир талантов»', W / 2, topY + 14);
    }
  }

  const headingText = (params.customHeading || 'ДИПЛОМ').trim();
  ctx.fillStyle = '#0f172a';
  ctx.font = headingText.length > 8 ? '900 66px sans-serif' : '900 92px sans-serif';
  ctx.fillText(headingText, W / 2, 505);

  ctx.fillStyle = '#475569';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(params.isKids ? 'ПОБЕДИТЕЛЯ ТВОРЧЕСКОГО КОНКУРСА' : 'ЛАУРЕАТА ТВОРЧЕСКОГО КОНКУРСА', W / 2, 558);

  const badgeW = 380;
  const badgeH = 76;
  const badgeX = (W - badgeW) / 2;
  const badgeY = 612;

  ctx.save();
  ctx.shadowColor = 'rgba(217, 119, 6, 0.35)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX, badgeY + badgeH);
  bGrad.addColorStop(0, '#fef08a');
  bGrad.addColorStop(0.5, '#fbbf24');
  bGrad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = bGrad;
  drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 38);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.5;
  drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 38);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 34px sans-serif';
  ctx.fillText(params.romanPlace, W / 2, badgeY + 50);

  ctx.fillStyle = '#64748b';
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillText('Награждается', W / 2, 785);

  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 58px Georgia, serif';
  const afterAuthorY = wrapCanvasText(ctx, params.authorName, W / 2, 870, W - 240, 68);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, afterAuthorY - 40);
  ctx.lineTo(W - 220, afterAuthorY - 40);
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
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
    ctx.fillStyle = '#059669';
    ctx.font = 'bold 32px sans-serif';
    wrapCanvasText(ctx, `в конкурсе ${cleanTheme}`, W / 2, descY + 8, W - 240, 46);
  }

  const footerY = H - 175;
  const showOfficialDetails = params.useArenaStampAndDate !== false;

  if (showOfficialDetails) {
    drawOfficialBlueStamp(ctx, 275, footerY - 94);
  }

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, footerY);
  ctx.lineTo(510, footerY);
  ctx.moveTo(W - 510, footerY);
  ctx.lineTo(W - 140, footerY);
  ctx.stroke();

  if (showOfficialDetails && params.dateStr) {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(params.dateStr, W - 325, footerY - 14);
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '20px sans-serif';
  ctx.fillText(
    showOfficialDetails ? 'Оргкомитет арены' : 'Подпись организатора / печать',
    325,
    footerY + 34
  );
  ctx.fillText(
    showOfficialDetails ? 'Дата подведения итогов' : 'Дата',
    W - 325,
    footerY + 34
  );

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
