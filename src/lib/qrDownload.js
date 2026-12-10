function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function downloadQRCode({ qrUrl, fgColor, bgColor, logoUrl, showLogo, logoSize, frameStyle, labelText, downloadSize, fileName }) {
  const apiFg = (fgColor || '#000000').replace('#', '');
  const apiBg = (bgColor || '#FFFFFF').replace('#', '');
  const hasFrame = frameStyle && frameStyle !== 'none';
  const framePad = hasFrame ? Math.round(downloadSize * 0.1) : 0;
  const totalSize = downloadSize + framePad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = totalSize;
  canvas.height = totalSize;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, totalSize, totalSize);

  const qrImg = await loadImage(`https://api.qrserver.com/v1/create-qr-code/?size=${downloadSize}x${downloadSize}&data=${encodeURIComponent(qrUrl)}&color=${apiFg}&bgcolor=${apiBg}&qzone=2`);
  ctx.drawImage(qrImg, framePad, framePad, downloadSize, downloadSize);

  if (showLogo && logoUrl) {
    try {
      const logoImg = await loadImage(logoUrl);
      const logoPx = downloadSize * (logoSize / 100);
      const logoX = framePad + (downloadSize - logoPx) / 2;
      const logoY = framePad + (downloadSize - logoPx) / 2;
      ctx.fillStyle = bgColor;
      ctx.fillRect(logoX - 12, logoY - 12, logoPx + 24, logoPx + 24);
      ctx.drawImage(logoImg, logoX, logoY, logoPx, logoPx);
    } catch { /* logo load failed — skip */ }
  }

  if (hasFrame) {
    ctx.strokeStyle = fgColor;
    ctx.lineWidth = Math.max(3, Math.round(downloadSize * 0.015));
    const inset = ctx.lineWidth;
    if (frameStyle === 'rounded') {
      roundRect(ctx, inset, inset, totalSize - inset * 2, totalSize - inset * 2, 24);
      ctx.stroke();
    } else {
      ctx.strokeRect(inset, inset, totalSize - inset * 2, totalSize - inset * 2);
    }
    if (labelText) {
      ctx.fillStyle = fgColor;
      ctx.font = `bold ${Math.round(downloadSize * 0.055)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, totalSize / 2, totalSize - framePad / 2);
    }
  }

  canvas.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}