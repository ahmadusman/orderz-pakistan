import React from 'react';
import { Heart } from 'lucide-react';
import {
  AddButton, ItemPrice, ItemTags, isDiscounted, needsOptions,
} from './classicDesignParts';

// Classic Design 1 — Popular: the vendor's featured dishes as big horizontal
// cards (photo, save heart, name, meta, price, Add). The voucher pill only
// appears on a discounted dish, so the card never lies about a price.

export default function ClassicDesign1Popular({
  title, items = [], currency, design, onOpen, onAdd, savedIds = [], onToggleSave,
  disabled = false,
}) {
  if (!items.length) return null;
  return (
    <section style={{ marginTop: 18 }}>
      <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--c1-ink)', padding: '0 16px' }}>
        {title || 'Popular'}
      </h2>
      <div
        className="c1-noscroll flex gap-3"
        style={{ overflowX: 'auto', padding: '10px 16px 2px', scrollbarWidth: 'none' }}
      >
        {items.map((item) => {
          const saved = savedIds.includes(item.id);
          const meta = [
            design?.show_prep_time !== false && item.preparation_time ? `${item.preparation_time} min` : null,
            item.serves ? `Serves ${item.serves}` : null,
          ].filter(Boolean).join(' · ');

          return (
            <div
              key={item.id}
              style={{
                flex: '0 0 auto', width: 214, backgroundColor: '#fff',
                border: '1px solid #eef0f2', borderRadius: 16, overflow: 'hidden',
              }}
            >
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => onOpen(item)}
                  aria-label={item.name}
                  style={{ display: 'block', width: '100%', height: 126, border: 'none', padding: 0, backgroundColor: 'var(--c1-chip)' }}
                >
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: 30 }}>🍽️</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSave(item.id)}
                  aria-label={saved ? `Remove ${item.name} from saved dishes` : `Save ${item.name}`}
                  aria-pressed={saved}
                  style={{
                    position: 'absolute', top: 8, right: 8, width: 28, height: 28,
                    borderRadius: '50%', border: 'none', display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                    background: 'rgba(255,255,255,0.92)', color: saved ? '#e0245e' : 'var(--c1-soft)',
                  }}
                >
                  <Heart size={15} fill={saved ? 'currentColor' : 'none'} />
                </button>
                {isDiscounted(item) && (
                  <span
                    style={{
                      position: 'absolute', left: 8, bottom: 8, fontSize: 9.5, fontWeight: 800,
                      letterSpacing: 0.4, color: '#fff', backgroundColor: 'var(--c1-deal)',
                      borderRadius: 6, padding: '3px 6px',
                    }}
                  >
                    {item.discount_type === 'percentage' ? `SAVE ${item.discount_value}%` : `SAVE ${currency}${item.discount_value}`}
                  </span>
                )}
              </div>

              <div style={{ padding: '9px 11px 11px' }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3 }}>
                  {item.name}
                </p>
                {meta && (
                  <p style={{ fontSize: 10.5, color: 'var(--c1-soft)', marginTop: 2 }}>{meta}</p>
                )}
                <ItemTags item={item} design={design} />
                <div className="flex items-center justify-between" style={{ marginTop: 7 }}>
                  <ItemPrice item={item} currency={currency} />
                  <AddButton
                    onClick={() => (needsOptions(item) ? onOpen(item) : onAdd(item))}
                    disabled={disabled || !item.is_available}
                    label={`Add ${item.name} to cart`}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}