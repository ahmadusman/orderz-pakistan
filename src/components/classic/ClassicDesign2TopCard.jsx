import React from 'react';
import { Bell, MapPin, ChevronDown, Search, X, Map } from 'lucide-react';
import { D2_HEADER_COLOR } from './classicDesign2Parts';

// Classic Design 2 — the dark top card.
//
// Always dark, whatever the vendor's brand colour: the customer's location,
// the store identity and the notification bell have to stay legible over any
// photo or clip, so the card owns its own ink instead of following the theme.
// The brand only shows through as accents (the search ring, the map button).
//
// Background media falls back in one order and never leaves an empty area:
//   AI promo video → the vendor's banner/hero image → the brand gradient.
// A dark gradient sits on top of whichever one is showing so the text reads.

const MEDIA_LAYERS = { position: 'absolute', inset: 0, width: '100%', height: '100%' };

const iconBtn = {
  width: 36, height: 36, borderRadius: '50%', flexShrink: 0, border: 'none',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  backgroundColor: 'rgba(255,255,255,0.16)', color: '#fff',
};

export default function ClassicDesign2TopCard({
  storeName = 'Restaurant', logo = '', address = '', locating = false,
  video = '', poster = '', image = '',
  query = '', onQueryChange, searchRef,
  onOpenLocation, onOpenDirections, onOpenNotifications, welcome = null,
}) {
  // The card carries identity, location, the vendor's welcome message and search
  // ONLY. No offer copy is lifted into it: a "today's special" belongs in the
  // Deals & Offers band.
  // The vendor's uploaded logo in a white disc; a store with no logo keeps the
  // same disc and shows its initial, so the row never changes shape.
  const monogram = storeName.trim().charAt(0).toUpperCase() || 'R';

  return (
    <div style={{ position: 'relative', zIndex: 20 }}>
      {/* The card owns the very top of the screen: .d2-safe-top carries its dark
          surface on behind the status bar (notch / Dynamic Island) and starts the
          content below the inset, so the clock and battery sit on the dark
          header instead of a white strip. */}
      <div
        data-testid="d2-hero-card"
        className="d2-safe-top"
        style={{
          position: 'relative', overflow: 'hidden',
          backgroundColor: D2_HEADER_COLOR,
          borderBottomLeftRadius: 26, borderBottomRightRadius: 26,
          minHeight: 224,
        }}
      >
        {/* Background media — exactly one of the three ever renders. */}
        <div style={MEDIA_LAYERS} aria-hidden="true">
          {video ? (
            <video
              data-testid="d2-hero-video"
              src={video}
              poster={poster || undefined}
              autoPlay
              muted
              loop
              playsInline
              style={{ ...MEDIA_LAYERS, objectFit: 'cover' }}
            />
          ) : image ? (
            <img
              data-testid="d2-hero-image"
              src={image}
              alt=""
              style={{ ...MEDIA_LAYERS, objectFit: 'cover' }}
            />
          ) : (
            <div
              data-testid="d2-hero-gradient"
              style={{ ...MEDIA_LAYERS, background: 'linear-gradient(150deg, var(--brand), var(--brand-2))' }}
            />
          )}
        </div>

        {/* Readability overlay over any clip or photo. */}
        <div
          style={{
            position: 'absolute', inset: 0,
            background: 'linear-gradient(180deg, rgba(9,10,13,0.72) 0%, rgba(9,10,13,0.42) 42%, rgba(9,10,13,0.88) 100%)',
          }}
        />

        <div style={{ position: 'relative', padding: '12px 16px 40px', color: '#fff' }}>
          <div className="flex items-center gap-2">
            {/* Restaurant logo — white disc so a transparent or dark logo stays
                legible over any clip, with a soft shadow to lift it off the video. */}
            <div
              className="d2-logo"
              data-testid="d2-logo"
              style={{
                width: 36, height: 36, borderRadius: '50%', background: '#fff',
                overflow: 'hidden', flexShrink: 0, display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
              }}
            >
              {logo ? (
                <img
                  src={logo}
                  alt={storeName}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <span style={{ color: '#14161a', fontWeight: 800, fontSize: 15 }}>{monogram}</span>
              )}
            </div>

            {/* The customer's delivery location — the shared customer-location
                store, never the restaurant's address. Centred between the two
                36px discs so it sits dead centre on the row. */}
            <button
              type="button"
              onClick={onOpenLocation}
              className="min-w-0 flex-1"
              style={{ background: 'none', border: 'none', padding: 0, color: '#fff', textAlign: 'center' }}
              aria-label={address ? `Deliver to ${address}. Change delivery location` : 'Set your delivery location'}
            >
              <span style={{ display: 'block', fontSize: 9.5, fontWeight: 700, letterSpacing: 0.7, textTransform: 'uppercase', opacity: 0.8 }}>
                Delivery location
              </span>
              <span className="flex items-center justify-center gap-1" style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.4 }}>
                <MapPin size={12} style={{ flexShrink: 0 }} />
                <span className="truncate" style={address ? undefined : { opacity: 0.9 }}>
                  {address || (locating ? 'Finding your location…' : 'Set your location')}
                </span>
                <ChevronDown size={12} style={{ flexShrink: 0, opacity: 0.85 }} />
              </span>
            </button>

            <button type="button" onClick={onOpenNotifications} aria-label="Notifications" style={iconBtn}>
              <Bell size={17} />
            </button>
          </div>

          {/* The vendor's welcome message (Design 1's strip component) sits on the
              card itself, above the search bar. No promo band: the offer lives in
              the Deals & Offers band. */}
          {welcome}
        </div>
      </div>

      {/* Search pill + map button, overlapping the card's bottom edge. */}
      <div style={{ position: 'relative', zIndex: 25, display: 'flex', gap: 8, margin: '-20px 16px 0' }}>
        <div
          className="flex items-center gap-2"
          style={{
            flex: 1, minWidth: 0, backgroundColor: '#fff', borderRadius: 999,
            padding: '0 12px', height: 42, boxShadow: '0 6px 18px rgba(0,0,0,0.16)',
          }}
        >
          <Search size={16} style={{ color: 'var(--c1-soft)', flexShrink: 0 }} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => onQueryChange?.(e.target.value)}
            placeholder={`Search ${storeName}…`}
            style={{
              flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent',
              fontSize: 13, color: 'var(--c1-ink)',
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange?.('')}
              aria-label="Clear search"
              style={{ border: 'none', background: 'none', padding: 0, color: 'var(--c1-soft)' }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenDirections}
          aria-label="Directions to the restaurant"
          style={{
            width: 42, height: 42, borderRadius: 14, flexShrink: 0, border: 'none',
            backgroundColor: 'var(--brand)', color: 'var(--on-brand)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
          }}
        >
          <Map size={18} />
        </button>
      </div>
    </div>
  );
}