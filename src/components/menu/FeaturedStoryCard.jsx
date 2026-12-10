import React from 'react';
import { Plus } from 'lucide-react';

// Featured Story — the customer-menu (mobile) half of featured_style: 'story'.
// One large full-width hero card per dish, stacked under the section title;
// featured_max caps the band at 3-4 dishes so the featured section gives the
// visual impact of a full-screen story layout without pushing the rest of the
// menu six screens down. Fully themed from the --of-* tokens the customer
// menu already renders from.
export default function FeaturedStoryCard({ item, designConfig, currency, onClick }) {
  const hasDiscount = item.has_discount && item.discount_value > 0;
  const displayPrice = hasDiscount
    ? (item.discount_type === 'percentage'
      ? (item.base_price * (1 - item.discount_value / 100))
      : (item.base_price - item.discount_value))
    : item.base_price;

  return (
    <div
      className="w-full cursor-pointer"
      onClick={onClick}
      style={{
        background: 'var(--of-color-card)',
        border: 'var(--of-border-width) solid var(--of-color-card-border)',
        borderRadius: 'var(--of-radius-card)',
        overflow: 'hidden',
      }}
    >
      <div className="relative w-full" style={{ aspectRatio: '16 / 9', background: 'var(--of-color-bg)' }}>
        {item.image_url ? (
          <img src={item.image_url} alt={item.name} loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-4xl" style={{ color: 'var(--of-color-text-muted)' }}>🍽️</div>
        )}
        {hasDiscount && (
          <div className="absolute top-2 left-2 text-white text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'var(--of-color-danger)' }}>
            {item.discount_type === 'percentage' ? `${item.discount_value}%` : `-${currency}${item.discount_value}`}
          </div>
        )}
        <div
          className="absolute bottom-2 right-2 w-9 h-9 rounded-full flex items-center justify-center shadow-md"
          style={{ background: 'var(--of-color-card)', border: '1px solid var(--of-color-card-border)' }}
        >
          <Plus className="w-4 h-4" style={{ color: designConfig?.primary_color || '#3B82F6' }} />
        </div>
      </div>
      <div className="flex items-start justify-between gap-3" style={{ padding: 'var(--of-card-padding, 12px)' }}>
        <div className="min-w-0">
          <p className="font-semibold text-base leading-tight truncate" style={{ fontFamily: 'var(--of-font-display)', color: 'var(--of-color-text)' }}>{item.name}</p>
          {designConfig?.show_item_description !== false && item.description && (
            <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--of-color-text-muted)' }}>{item.description}</p>
          )}
        </div>
        <div className="text-right shrink-0">
          {hasDiscount && (
            <p className="text-xs line-through" style={{ color: 'var(--of-color-text-muted)' }}>{currency} {item.base_price?.toFixed(2)}</p>
          )}
          <p className="text-base font-bold" style={{ color: 'var(--of-color-primary)' }}>{currency} {displayPrice?.toFixed(2)}</p>
        </div>
      </div>
    </div>
  );
}