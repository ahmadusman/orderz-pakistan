import React, { useEffect, useRef, useState } from 'react';

// Classic Design 1 — the banner band. Sits BELOW Deals & Offers (header →
// search → categories → deals → banners → popular → menu).
//
// Two shapes, chosen by design_config.banner_orientation:
//   horizontal → one full-width 2:1 landscape slide at a time, auto-advancing,
//                with dots (the original look);
//   vertical   → a horizontal-scrolling row of ~3:4 portrait cards, about two
//                visible, no auto-advance.
//
// `cards` are { id, image_url, item }: `item` is the linked product, and a
// banner without one is display-only (rendered as a plain block, never a dead
// button). Everything brand-coloured comes from --brand, so it stays themed.

const ADVANCE_MS = 3800;

// A banner's media: an uploaded image, or a promo clip from the AI generator.
// A video plays muted, looping and inline (the poster shows until it loads and
// stays as the fallback if playback fails), and it keeps the same tap target.
// AI clips carry no lettering of their own — the approved greeting and headline
// are set over them here as real text, so they stay sharp at any size.
function BannerMedia({ card, storeName }) {
  const [failed, setFailed] = useState(false);
  const poster = card.poster_url || card.image_url;
  const isVideo = card.media_type === 'video' && card.video_url && !failed;
  const ink = card.text_color || '#ffffff';

  return (
    <>
      {isVideo ? (
        <video
          src={card.video_url}
          poster={poster || undefined}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          onError={() => setFailed(true)}
          aria-label={card.headline || card.item?.name || `${storeName} offer`}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <img
          src={poster}
          alt={card.headline || card.item?.name || `${storeName} offer`}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      )}

      {isVideo && card.headline ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            padding: '12px 14px',
            pointerEvents: 'none',
            background: 'linear-gradient(to top, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0) 60%)',
          }}
        >
          {card.greeting ? (
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 600,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: ink,
                opacity: 0.9,
              }}
            >
              {card.greeting}
            </span>
          ) : null}
          <span
            style={{
              marginTop: 2,
              fontSize: 15,
              lineHeight: 1.15,
              fontWeight: 800,
              color: ink,
              textShadow: '0 1px 6px rgba(0,0,0,0.45)',
            }}
          >
            {card.headline}
          </span>
        </div>
      ) : null}
    </>
  );
}

export default function ClassicDesign1Banners({
  orientation = 'horizontal', cards = [], onOpen, storeName = 'Restaurant',
}) {
  const horizontal = orientation !== 'vertical';
  const [index, setIndex] = useState(0);
  const railRef = useRef(null);
  const count = cards.length;

  useEffect(() => {
    if (!horizontal || count < 2) return undefined;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), ADVANCE_MS);
    return () => clearInterval(id);
  }, [horizontal, count]);

  // Horizontal only: walk the rail in step with the timer/dots.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || !horizontal || count < 2) return;
    const child = rail.children[index];
    if (child && typeof rail.scrollTo === 'function') {
      rail.scrollTo({ left: child.offsetLeft - rail.offsetLeft, behavior: 'smooth' });
    }
  }, [index, count, horizontal]);

  if (!count) return null;

  return (
    <section style={{ marginTop: 18 }}>
      <div
        ref={railRef}
        className="c1-noscroll flex gap-3"
        style={{
          overflowX: 'auto',
          padding: '0 16px',
          scrollSnapType: 'x mandatory',
          scrollbarWidth: 'none',
        }}
      >
        {cards.map((card) => {
          const frame = horizontal
            ? { flex: '0 0 100%', aspectRatio: '2 / 1', scrollSnapAlign: 'start' }
            : { flex: '0 0 clamp(140px, 46%, 190px)', aspectRatio: '3 / 4', scrollSnapAlign: 'start' };

          const shell = {
            ...frame,
            borderRadius: 14,
            overflow: 'hidden',
            backgroundColor: 'var(--c1-chip)',
            border: 'none',
            padding: 0,
            display: 'block',
            position: 'relative',
            boxShadow: horizontal ? '0 8px 20px rgba(0,0,0,0.16)' : '0 4px 12px rgba(0,0,0,0.10)',
          };

          const inner = <BannerMedia card={card} storeName={storeName} />;

          return card.item ? (
            <button
              key={card.id}
              type="button"
              onClick={() => onOpen?.(card.item)}
              aria-label={`${card.item.name} banner`}
              className="c1-banner"
              style={shell}
            >
              {inner}
            </button>
          ) : (
            <div key={card.id} className="c1-banner" style={shell}>
              {inner}
            </div>
          );
        })}
      </div>

      {horizontal && count > 1 && (
        <div className="flex items-center justify-center gap-1.5" style={{ marginTop: 10 }}>
          {cards.map((card, i) => (
            <button
              key={card.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Banner ${i + 1}`}
              style={{
                width: i === index ? 16 : 6,
                height: 6,
                borderRadius: 999,
                border: 'none',
                padding: 0,
                transition: 'width 0.2s ease',
                backgroundColor: 'var(--brand)',
                opacity: i === index ? 1 : 0.35,
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}