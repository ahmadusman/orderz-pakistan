import React from 'react';
import { Plus } from 'lucide-react';
import { selectSpecialOffers } from '@/lib/specialOffers';

// Web counterpart of the mobile special-offers section (CustomerMenu ~L1987).
// Same data (items with has_discount && discount_value > 0). Opt-in on web
// (show_special_offers === true, gated at the call site). Rendered as a
// horizontal scroll strip — the web-width adaptation of the mobile grid.
// Discount price formula mirrors FeaturedItemCard exactly.
function displayPrice(item) {
  if (item.has_discount && item.discount_value > 0) {
    return item.discount_type === 'percentage'
      ? item.base_price * (1 - item.discount_value / 100)
      : item.base_price - item.discount_value;
  }
  return item.base_price;
}

export default function WebSpecialOffers({ items, currency, onItemClick, designConfig, storeOpen }) {
  const d = designConfig || {};
  const offers = selectSpecialOffers(items, 8);
  if (!offers.length) return null;
  return (
    <div className="mb-8">
      <h2 className="text-xl font-bold text-gray-900 mb-1">
        {d.special_offers_title || 'Special Offers'} 🔥
      </h2>
      <div className="flex gap-3 overflow-x-auto pb-3 mt-3 hide-scrollbar">
        {offers.map((item) => {
          const price = displayPrice(item);
          return (
            <div
              key={item.id}
              className="cursor-pointer group flex-shrink-0"
              style={{ width: '180px' }}
              onClick={() => storeOpen && onItemClick?.(item)}
            >
              <div className="relative rounded-xl overflow-hidden bg-gray-100 aspect-square mb-2">
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300 text-4xl">🍽️</div>
                )}
                {d.show_discount_badge !== false && (
                  <span className="absolute top-2 left-2 bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                    {item.discount_type === 'percentage'
                      ? `${item.discount_value}%`
                      : `-${currency}${item.discount_value}`}
                  </span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    storeOpen && onItemClick?.(item);
                  }}
                  className="absolute bottom-2 right-2 w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-md hover:scale-110 transition border border-gray-200"
                >
                  <Plus className="w-4 h-4 text-gray-700" />
                </button>
              </div>
              <p className="font-semibold text-sm text-gray-900 leading-tight line-clamp-1">{item.name}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-sm font-bold text-red-600">
                  {currency} {price.toFixed(2)}
                </span>
                {item.has_discount && item.discount_value > 0 && (
                  <span className="text-xs text-gray-400 line-through">
                    {currency} {item.base_price?.toFixed(2)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}