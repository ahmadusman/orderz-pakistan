import React from 'react';
import { Plus } from 'lucide-react';

// Showcase web layout: one product card in the 4-up menu grid. Tapping it
// opens the shared ItemDetailDialog (variations / add-ons / quantity), so the
// card itself only shows the photo, name, short description and price.
export default function ShowcaseProductCard({ item, currency = 'USD', primary = '#111827', showDescription = true, onOpen }) {
  const price = Number(item.base_price) || 0;
  return (
    <button
      type="button"
      onClick={() => onOpen?.(item)}
      className="group text-left bg-white rounded-2xl border border-gray-200 overflow-hidden transition hover:shadow-lg hover:-translate-y-0.5"
    >
      <div className="relative aspect-[4/3] bg-gray-100 overflow-hidden">
        {item.image_url ? (
          <img
            src={item.image_url}
            alt={item.name}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-300 text-2xl font-bold">
            {(item.name || '?').slice(0, 1).toUpperCase()}
          </div>
        )}
        {item.is_featured ? (
          <span
            className="absolute top-2 left-2 rounded-full text-[11px] font-semibold px-2 py-0.5 text-white"
            style={{ backgroundColor: primary }}
          >
            Popular
          </span>
        ) : null}
      </div>

      <div className="p-3">
        <p className="font-semibold text-gray-900 leading-snug line-clamp-2">{item.name}</p>
        {showDescription && item.description ? (
          <p className="text-xs text-gray-500 mt-1 line-clamp-2">{item.description}</p>
        ) : null}
        <div className="flex items-center justify-between mt-3">
          <span className="font-bold text-gray-900">
            {currency} {price.toFixed(2)}
          </span>
          <span
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-white"
            style={{ backgroundColor: primary }}
          >
            <Plus className="w-4 h-4" />
          </span>
        </div>
      </div>
    </button>
  );
}