import React from 'react';

// Horizontal category chips shared by the Compact and Gallery bodies. Selecting
// a chip scrolls that category's section into view; the sections themselves
// carry a scroll-margin so they clear the shell's sticky search bar.
export function categorySectionId(id) {
  return `c1-cat-${id}`;
}

export function scrollToCategory(id) {
  const el = document.getElementById(categorySectionId(id));
  if (el?.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function ClassicCategoryChips({ sections = [], activeId, onSelect, sticky = true }) {
  if (!sections.length) return null;

  const containerStyle = sticky
    ? { position: 'sticky', top: 56, zIndex: 20, backgroundColor: '#fff', padding: '8px 0' }
    : { padding: '8px 0' };

  return (
    <div style={containerStyle}>
      <div
        className="c1-noscroll"
        style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '0 16px' }}
      >
        {sections.map(({ cat }) => {
          const isActive = cat.id === activeId;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect?.(cat)}
              style={{
                flexShrink: 0,
                height: 30,
                padding: '0 13px',
                borderRadius: 999,
                border: 'none',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: 12,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                backgroundColor: isActive ? 'var(--brand)' : 'var(--c1-chip)',
                color: isActive ? 'var(--on-brand)' : 'var(--c1-ink)',
              }}
            >
              {cat.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}