import React from 'react';

// Classic Design 1 — Deals & Offers. Square cards whose TOP is the brand
// gradient and whose LOWER HALF is the offer's own photo tucked up under it.
// The divider curves UPWARD: the photo's rounded top corners rise in the middle
// (∩) while the brand block behind them keeps a straight bottom edge, so its
// corners appear to dip. The photo therefore sits ABOVE the brand block.
//
// Cards are built by @/lib/specialOffers (buildDealCards) from BOTH sources —
// the vendor's discounted dishes and the vendor's own Deals list — so this band
// and the web Special Offers block never disagree. A card with no `item` is a
// vendor-authored poster: it opens nothing.
//
// The rules the curve depends on live in the <style> below as real CSS, so a
// stray inline-style edit can't flatten the design:
//   .deal      { aspect-ratio: 1 }
//   .deal .dtop{ z-index: 1 }                     straight bottom edge, under the photo
//   .deal .dimg{ z-index: 2; border-radius: 50% 50% 0 0 / 26px 26px 0 0 }

const DEAL_CSS = `
.c1-deals .deal { aspect-ratio: 1; }
.c1-deals .deal .dtop { z-index: 1; }
.c1-deals .deal .dimg {
  position: relative;
  z-index: 2;
  border-radius: 50% 50% 0 0 / 20px 20px 0 0;
}
`;

export default function ClassicDesign1Deals({ title, cards = [], onOpen }) {
  if (!cards.length) return null;
  return (
    <section className="c1-deals" style={{ marginTop: 18 }}>
      <style>{DEAL_CSS}</style>
      <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--c1-ink)', padding: '0 16px' }}>
        {title || 'Deals & Offers'}
      </h2>
      <div
        className="c1-noscroll flex gap-3"
        style={{ overflowX: 'auto', padding: '10px 16px 2px', scrollbarWidth: 'none' }}
      >
        {cards.map((card) => {
          const shell = {
            flex: '0 0 auto',
            width: 'clamp(112px, 33vw, 128px)',
            borderRadius: 18,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'var(--c1-chip)',
            border: 'none',
            padding: 0,
            textAlign: 'left',
          };
          const body = (
            <>
              <div
                className="dtop"
                style={{
                  // 58% (not 56%) keeps a two-line headline clear of the photo's
                  // risen middle on the narrowest phones, where the band is only
                  // 150px wide and the photo reaches 18px up into it.
                  height: '58%',
                  position: 'relative',
                  background: 'linear-gradient(135deg, var(--brand), var(--brand-2))',
                  color: 'var(--on-brand)',
                  padding: '10px 11px 0',
                }}
              >
                {card.eyebrow && (
                  <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: 0.6, opacity: 0.9 }}>
                    {card.eyebrow}
                  </p>
                )}
                <p
                  style={{
                    fontSize: 12, fontWeight: 800, lineHeight: 1.2, marginTop: 2,
                    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                  }}
                >
                  {card.headline}
                </p>
              </div>
              <div
                className="dimg"
                style={{
                  flex: 1,
                  marginTop: -14,
                  backgroundImage: card.image_url ? `url(${card.image_url})` : 'none',
                  backgroundColor: 'var(--c1-chip)',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  display: card.image_url ? 'block' : 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                }}
              >
                {card.image_url ? null : '🍽️'}
              </div>
            </>
          );

          // A discounted dish opens its dish sheet; a vendor-authored poster has
          // nothing to open, so it renders as a plain card rather than a dead button.
          return card.item ? (
            <button
              key={card.id}
              type="button"
              onClick={() => onOpen?.(card.item)}
              className="deal"
              style={shell}
            >
              {body}
            </button>
          ) : (
            <div key={card.id} className="deal" style={shell}>
              {body}
            </div>
          );
        })}
      </div>
    </section>
  );
}