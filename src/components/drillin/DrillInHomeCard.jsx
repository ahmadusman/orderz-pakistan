import React from 'react';

// Photo-led promo card used on the Drill-In Home screen (and the web landing).
// Bold name, price in the brand colour; tapping opens the item detail dialog,
// exactly like tapping a card on the classic menu.
export default function DrillInHomeCard({ item, currency, onClick, webMode = false }) {
  let price = item.base_price || 0;
  let offLabel = null;
  if (item.has_discount && item.discount_value > 0) {
    if (item.discount_type === 'percentage') {
      price = price - (price * item.discount_value / 100);
      offLabel = `${item.discount_value}% OFF`;
    } else {
      price = price - item.discount_value;
      offLabel = `${currency} ${item.discount_value} OFF`;
    }
    price = Math.max(0, price);
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left active:scale-[0.98] transition"
      style={webMode ? { width: '100%' } : { width: 176, flexShrink: 0 }}
    >
      <div
        className="relative w-full overflow-hidden bg-gray-100"
        style={{ aspectRatio: '4 / 3', borderRadius: 'var(--of-radius-card, 16px)' }}
      >
        {item.image_url ? (
          <img src={item.image_url} alt={item.name} className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-center text-3xl font-bold"
            style={{ color: 'var(--of-color-text-muted)' }}
          >
            {item.name?.charAt(0)}
          </div>
        )}
        {offLabel && (
          <span
            className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
            style={{ background: 'var(--of-color-primary)' }}
          >
            {offLabel}
          </span>
        )}
      </div>
      <p className="mt-2 font-bold text-[15px] truncate" style={{ color: 'var(--of-color-text)' }}>
        {item.name}
      </p>
      <p className="text-sm font-bold" style={{ color: 'var(--of-color-primary)' }}>
        {currency} {price.toFixed(2)}
      </p>
    </button>
  );
}