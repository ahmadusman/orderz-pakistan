import React from 'react';
import { ChevronRight } from 'lucide-react';

// Category navigation variants for the tokenized web menu. The default
// (circle_thumbs) is NOT rendered here — CustomerMenu keeps CategoryTabBar for
// that so the default render stays byte-identical. These branches only render
// when a vendor opts into text_tabs / sidebar_list / grid_cards / list_rows.
//
// All colours / radii / fonts read from the active theme's --of-* tokens (the
// component lives inside WebMenuThemeProvider). Responsive: sidebar_list is a
// left column on desktop and collapses to a horizontal scroller under 768px.

export default function MenuCategoryNav({ variant, categories, selectedCategory, onSelect }) {
  if (variant === 'text_tabs') {
    return (
      <div className="flex gap-2 overflow-x-auto hide-scrollbar py-1">
        {categories.map((c) => {
          const active = selectedCategory === 'all' ? false : selectedCategory === c.id;
          return (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              className="px-4 py-2 whitespace-nowrap text-sm font-medium transition"
              style={{
                color: active ? 'var(--of-color-on-primary)' : 'var(--of-color-text)',
                background: active ? 'var(--of-color-primary)' : 'transparent',
                borderBottom: active ? `2px solid var(--of-color-primary)` : '2px solid transparent',
                borderRadius: 'var(--of-radius-button)',
              }}
            >
              {c.name}
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'grid_cards') {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 py-1">
        {categories.map((c) => {
          const active = selectedCategory === c.id;
          return (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              className="aspect-square flex flex-col items-center justify-center gap-2 p-2"
              style={{
                background: active ? 'var(--of-color-primary)' : 'var(--of-color-card)',
                color: active ? 'var(--of-color-on-primary)' : 'var(--of-color-text)',
                border: `1px solid var(--of-color-card-border)`,
                borderRadius: 'var(--of-radius-card)',
                boxShadow: 'var(--of-shadow-card)',
              }}
            >
              {c.image_url ? (
                <img src={c.image_url} alt={c.name} className="w-12 h-12 object-cover" style={{ borderRadius: 'var(--of-radius-image)' }} />
              ) : (
                <span className="w-12 h-12" style={{ background: 'var(--of-color-card-border)', borderRadius: 'var(--of-radius-image)' }} />
              )}
              <span className="text-xs font-medium text-center leading-tight">{c.name}</span>
            </button>
          );
        })}
      </div>
    );
  }

  // list_rows — QSR-style vertical list of full-width rows: small square
  // thumbnail left, large bold name, chevron right. Rendered in the main
  // content (never the sticky bar) by CustomerMenu.
  if (variant === 'list_rows') {
    return (
      <div className="py-1">
        {categories.map((c) => {
          const active = selectedCategory === c.id;
          return (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              className="w-full flex items-center gap-3 px-3 py-3 text-left transition"
              style={{
                borderBottom: '1px solid var(--of-color-card-border)',
                background: active ? 'var(--of-color-primary)' : 'var(--of-color-card)',
              }}
            >
              {c.image_url ? (
                <img src={c.image_url} alt={c.name} className="w-11 h-11 object-cover shrink-0" style={{ borderRadius: 6 }} />
              ) : (
                <span
                  className="w-11 h-11 flex items-center justify-center shrink-0"
                  style={{
                    background: active ? 'rgba(255,255,255,0.25)' : 'var(--of-color-card-border)',
                    borderRadius: 6,
                    fontFamily: 'var(--of-font-display)',
                    fontWeight: 700,
                    color: active ? 'var(--of-color-on-primary)' : 'var(--of-color-text)',
                  }}
                >
                  {c.name.charAt(0)}
                </span>
              )}
              <span
                className="flex-1 min-w-0 truncate"
                style={{
                  fontFamily: 'var(--of-font-display)',
                  fontWeight: 700,
                  fontSize: 'calc(var(--of-text-base, 16px) * 1.05)',
                  color: active ? 'var(--of-color-on-primary)' : 'var(--of-color-text)',
                }}
              >
                {c.name}
              </span>
              <ChevronRight
                className="w-5 h-5 shrink-0"
                style={{ color: active ? 'var(--of-color-on-primary)' : 'var(--of-color-text-muted)' }}
              />
            </button>
          );
        })}
      </div>
    );
  }

  // sidebar_list — left column on desktop (≥768px), horizontal scroller on mobile.
  return (
    <>
      <style>{`
        .of-cat-sidebar { display: flex; overflow-x: auto; }
        @media (min-width: 768px) { .of-cat-sidebar { display: flex; flex-direction: column; overflow: visible; } }
      `}</style>
      <div className="of-cat-sidebar hide-scrollbar gap-1 py-1 md:w-48 md:mr-4 md:shrink-0">
        {categories.map((c) => {
          const active = selectedCategory === c.id;
          return (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              className="px-3 py-2 text-left whitespace-nowrap text-sm font-medium transition"
              style={{
                color: active ? 'var(--of-color-on-primary)' : 'var(--of-color-text)',
                background: active ? 'var(--of-color-primary)' : 'transparent',
                borderRadius: 'var(--of-radius-button)',
              }}
            >
              {c.name}
            </button>
          );
        })}
      </div>
    </>
  );
}