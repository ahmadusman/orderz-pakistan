import React from 'react';
import { Plus } from 'lucide-react';

export default function FeaturedItemCard({ item, designConfig, currency, onClick, vendorId, vendorName }) {
  const displayPrice = item.has_discount && item.discount_value > 0
    ? (item.discount_type === 'percentage'
      ? (item.base_price * (1 - item.discount_value / 100))
      : (item.base_price - item.discount_value))
    : item.base_price;

  return (
    <div className="flex-shrink-0" style={{ width: '140px' }}>
      <div className="cursor-pointer group" onClick={onClick}>
        <div className="relative overflow-hidden" style={{ aspectRatio: '1 / 1', borderRadius: `${designConfig.card_border_radius || 12}px`, backgroundColor: designConfig.card_bg_color || '#FFFFFF' }}>
          {item.image_url ? (
            <img src={item.image_url} alt={item.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-3xl" style={{ color: 'var(--of-color-text-muted)' }}>🍽️</div>
          )}
          {item.has_discount && item.discount_value > 0 && (
            <div className="absolute top-1 left-1 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: 'var(--of-color-danger)' }}>
              {item.discount_type === 'percentage' ? `${item.discount_value}%` : `-${currency}${item.discount_value}`}
            </div>
          )}
          <div className="absolute bottom-1 right-1 w-7 h-7 rounded-full flex items-center justify-center shadow-md group-hover:scale-110 transition" style={{ background: 'var(--of-color-card)', border: '1px solid var(--of-color-card-border)' }}>
            <Plus className="w-4 h-4" style={{ color: designConfig.primary_color || '#3B82F6' }} />
          </div>
        </div>
        <div className="mt-1.5 px-0.5">
          <p className="font-semibold text-sm leading-tight line-clamp-1" style={{ color: 'var(--of-color-text)' }}>{item.name}</p>
          <div className="flex items-center gap-1 mt-0.5">
            {item.has_discount && item.discount_value > 0 && (
              <span className="text-xs line-through" style={{ color: 'var(--of-color-text-muted)' }}>{currency} {item.base_price?.toFixed(2)}</span>
            )}
            <span className="text-sm font-bold" style={{ color: designConfig.primary_color || '#3B82F6' }}>
              {currency} {displayPrice?.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}