import React from 'react';
import { Heart } from 'lucide-react';
import { AccentPrice, DiscountBadge, RatingPill } from './classicDesign2Parts';

// Classic Design 2 — "Popular": photo-forward horizontal cards. The photo is
// the card (130px tall), with the discount badge top-left and the save heart
// top-right; the name, rating and price sit under it. The badge and the
// struck-through original price only appear on a dish that really is discounted.

export default function ClassicDesign2Popular({
  title, items = [], currency, onOpen, savedIds = [], onToggleSave,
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
          return (
            <div
              key={item.id}
              style={{
                flex: '0 0 auto', width: 176, backgroundColor: '#fff',
                border: '1px solid #eef0f2', borderRadius: 18, overflow: 'hidden',
              }}
            >
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => onOpen(item)}
                  aria-label={item.name}
                  style={{
                    display: 'block', width: '100%', height: 130, border: 'none', padding: 0,
                    backgroundColor: 'var(--c1-chip)',
                  }}
                >
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: 30 }}>🍽️</span>
                  )}
                </button>

                <DiscountBadge item={item} currency={currency} />

                <button
                  type="button"
                  onClick={() => onToggleSave(item.id)}
                  aria-label={saved ? `Remove ${item.name} from saved dishes` : `Save ${item.name}`}
                  aria-pressed={saved}
                  style={{
                    position: 'absolute', top: 8, right: 8, width: 28, height: 28,
                    borderRadius: '50%', border: 'none', display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                    background: 'rgba(255,255,255,0.92)',
                    color: saved ? '#e0245e' : 'var(--c1-soft)',
                  }}
                >
                  <Heart size={15} fill={saved ? 'currentColor' : 'none'} />
                </button>
              </div>

              <div style={{ padding: '9px 11px 11px' }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3 }}>
                  {item.name}
                </p>
                <div style={{ marginTop: 3 }}>
                  <RatingPill item={item} />
                </div>
                <div style={{ marginTop: 6 }}>
                  <AccentPrice item={item} currency={currency} size={13.5} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}