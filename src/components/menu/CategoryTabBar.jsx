import React from 'react';

// Renders inside WebMenuThemeProvider, so neutral/semantic colours read the
// `--of-*` tokens (text, text-muted, bg, on-primary) instead of hardcoded
// Tailwind grays. The active/selected state keeps the inline primaryColor so
// it tracks the vendor's brand colour exactly.
export default function CategoryTabBar({ categories, selectedCategory, onSelect, designConfig }) {
  const primaryColor = designConfig?.primary_color || '#000';
  const categoryStyle = designConfig?.category_style || 'tabs'; // 'tabs', 'circular', 'rounded', 'square', 'pills'
  const cardRadius = categoryStyle === 'circular' ? 'rounded-full' : categoryStyle === 'rounded' ? 'rounded-2xl' : 'rounded-lg';
  const sizeMap = { small: 'w-10 h-10', medium: 'w-14 h-14', large: 'w-16 h-16' };
  const cardSize = sizeMap[designConfig?.category_card_size] || sizeMap.medium;

  // Subtle muted surface that tracks the theme (light on dark themes, grey on
  // light) — replaces the hardcoded #F3F4F6 / bg-gray-100 inactive backgrounds.
  const mutedSurface = 'color-mix(in srgb, var(--of-color-text) 8%, var(--of-color-bg))';
  const mutedText = 'var(--of-color-text-muted)';
  const onPrimary = 'var(--of-color-on-primary, #fff)';

  // Pills style — text only
  if (categoryStyle === 'pills') {
    return (
      <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-2 pt-1">
        <button
          onClick={() => onSelect('all')}
          className="flex-shrink-0 px-4 py-2 text-sm font-medium rounded-full transition-colors whitespace-nowrap"
          style={selectedCategory === 'all' ? { backgroundColor: primaryColor, color: onPrimary } : { backgroundColor: mutedSurface, color: mutedText }}
        >
          All
        </button>
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => onSelect(cat.id)}
            className="flex-shrink-0 px-4 py-2 text-sm font-medium rounded-full transition-colors whitespace-nowrap"
            style={selectedCategory === cat.id ? { backgroundColor: primaryColor, color: onPrimary } : { backgroundColor: mutedSurface, color: mutedText }}
          >
            {cat.name}
          </button>
        ))}
      </div>
    );
  }

  // Circular/grid style — shows images prominently
  if (categoryStyle === 'circular' || categoryStyle === 'rounded' || categoryStyle === 'square') {
    return (
      <div className="flex gap-3 overflow-x-auto hide-scrollbar pb-2 pt-1">
        {/* All button */}
        <button
          onClick={() => onSelect('all')}
          className="flex flex-col items-center flex-shrink-0 gap-1"
        >
          <div
            className={`${cardSize} ${cardRadius} flex items-center justify-center border-2 transition-all`}
            style={{
              backgroundColor: selectedCategory === 'all' ? primaryColor : mutedSurface,
              borderColor: selectedCategory === 'all' ? primaryColor : 'transparent'
            }}
          >
            <span className="text-xs font-bold" style={{ color: selectedCategory === 'all' ? onPrimary : mutedText }}>All</span>
          </div>
          <span className="text-[11px] font-medium" style={{ color: selectedCategory === 'all' ? primaryColor : mutedText }}>All</span>
        </button>

        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => onSelect(cat.id)}
            className="flex flex-col items-center flex-shrink-0 gap-1"
          >
            <div
              className={`${cardSize} ${cardRadius} overflow-hidden border-2 transition-all`}
              style={{
                borderColor: selectedCategory === cat.id ? primaryColor : 'transparent'
              }}
            >
              {cat.image_url ? (
                <img src={cat.image_url} alt={cat.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center" style={{ background: mutedSurface }}>
                  <span className="text-lg">{cat.name.charAt(0)}</span>
                </div>
              )}
            </div>
            <span
              className="text-[11px] font-medium text-center max-w-[60px] truncate"
              style={{ color: selectedCategory === cat.id ? primaryColor : mutedText }}
            >
              {cat.name}
            </span>
          </button>
        ))}
      </div>
    );
  }

  // Default flat tab-bar style (with optional small thumbnail)
  return (
    <div className="flex gap-0 overflow-x-auto hide-scrollbar">
      <button
        onClick={() => onSelect('all')}
        className="flex-shrink-0 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap"
        style={{
          borderBottomColor: selectedCategory === 'all' ? primaryColor : 'transparent',
          color: selectedCategory === 'all' ? primaryColor : mutedText
        }}
      >
        All
      </button>
      {categories.map(cat => (
        <button
          key={cat.id}
          onClick={() => onSelect(cat.id)}
          className="flex-shrink-0 flex flex-col items-center gap-0.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors"
          style={{
            borderBottomColor: selectedCategory === cat.id ? primaryColor : 'transparent',
            color: selectedCategory === cat.id ? primaryColor : mutedText,
            maxWidth: '90px'
          }}
        >
          {cat.image_url && (
            <img
              src={cat.image_url}
              alt={cat.name}
              className="w-7 h-7 rounded-full object-cover flex-shrink-0"
            />
          )}
          <span className="truncate w-full text-center text-xs">
            {cat.name.length > 10 ? cat.name.substring(0, 10) + '…' : cat.name}
          </span>
        </button>
      ))}
    </div>
  );
}