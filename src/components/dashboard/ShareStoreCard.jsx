import React from 'react';
import { Copy, QrCode, ExternalLink, Globe, Store } from 'lucide-react';

// "Share your store" card (operate band, right column). Replaces the old
// inline share row — identical handlers, chip presentation: 34px tall, card
// surface, 1px border token, 9px radius, 13px/500.
export default function ShareStoreCard({ menuUrl, webMenuUrl, vendorSlug, onCopyLink, onQrCode }) {
  const chips = [
    { icon: Copy, label: 'Copy link', onClick: onCopyLink },
    { icon: QrCode, label: 'QR code', onClick: onQrCode },
    { icon: ExternalLink, label: 'Mobile menu', onClick: () => window.open(menuUrl, '_blank') },
    { icon: Globe, label: 'Web menu', onClick: () => window.open(webMenuUrl, '_blank') },
    ...(vendorSlug
      ? [{ icon: Store, label: 'Public page', onClick: () => window.open(`/vendor/${vendorSlug}`, '_blank') }]
      : []),
  ];
  return (
    <div className="vd-card flex flex-col gap-3 px-5 py-[18px]">
      <h2 className="vd-h2">Share your store</h2>
      <div className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={chip.onClick}
            className="inline-flex h-[34px] items-center gap-1.5 rounded-vd-control border border-vd-border bg-vd-card px-3 text-[13px] font-medium text-vd-body transition hover:border-vd-accent"
          >
            <chip.icon className="h-3.5 w-3.5 text-vd-meta" />
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
}