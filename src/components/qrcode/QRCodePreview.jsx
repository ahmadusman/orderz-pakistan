import React from 'react';

export default function QRCodePreview({ qrUrl, fgColor, bgColor, logoUrl, logoSize, frameStyle, labelText, previewSize = 260 }) {
  const apiFg = (fgColor || '#000000').replace('#', '');
  const apiBg = (bgColor || '#FFFFFF').replace('#', '');
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${previewSize * 3}x${previewSize * 3}&data=${encodeURIComponent(qrUrl)}&color=${apiFg}&bgcolor=${apiBg}&qzone=2`;
  const logoPx = previewSize * ((logoSize || 20) / 100);
  const hasFrame = frameStyle && frameStyle !== 'none';

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        style={{
          padding: hasFrame ? '14px' : '0',
          border: hasFrame ? `4px solid ${fgColor}` : 'none',
          borderRadius: frameStyle === 'rounded' ? '16px' : '0',
          backgroundColor: bgColor,
        }}
      >
        <div className="relative" style={{ width: previewSize, height: previewSize }}>
          <img src={qrImgUrl} alt="QR Code" className="w-full h-full block" />
          {logoUrl && (
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden"
              style={{ width: logoPx, height: logoPx, border: `4px solid ${bgColor}`, borderRadius: '8px' }}
            >
              <img src={logoUrl} alt="Logo" className="w-full h-full object-contain" crossOrigin="anonymous" />
            </div>
          )}
        </div>
      </div>
      {hasFrame && labelText && (
        <p className="font-bold text-sm text-center" style={{ color: fgColor }}>{labelText}</p>
      )}
    </div>
  );
}