import React from 'react';

// Showcase web layout: the round category photo tiles under the hero. A
// category without a photo falls back to its initial on a brand tint.
export default function ShowcaseCategoryTiles({ categories = [], primary = '#111827', onSelect }) {
  if (!categories.length) return null;
  return (
    <div className="max-w-6xl mx-auto px-6 pt-8">
      <div className="flex gap-5 overflow-x-auto pb-2 no-scrollbar">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelect?.(cat.id)}
            className="group flex flex-col items-center gap-2 shrink-0 w-20"
          >
            {cat.image_url ? (
              <img
                src={cat.image_url}
                alt={cat.name}
                className="w-20 h-20 rounded-full object-cover ring-2 ring-transparent group-hover:ring-gray-900 transition"
              />
            ) : (
              <span
                className="w-20 h-20 rounded-full flex items-center justify-center text-lg font-bold text-white"
                style={{ backgroundColor: primary }}
              >
                {(cat.name || '?').slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="text-xs font-medium text-gray-700 text-center leading-tight line-clamp-2">
              {cat.name}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}