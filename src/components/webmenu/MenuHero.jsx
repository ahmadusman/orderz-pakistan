import React from 'react';
import { ShoppingCart, MapPin, Navigation } from 'lucide-react';

// Hero/header variants for the tokenized web menu. The default (photo) is NOT
// rendered here — CustomerMenu keeps the existing header for that so the
// default render stays byte-identical. These branches render only when a vendor
// opts into solid_band / gradient / split / minimal.
//
// Reads colours/fonts/radii from the active --of-* tokens (inside the provider).

export default function MenuHero({ variant, profile, design, cart, isStoreOpen, onShowCheckout, customerLocation, distanceFromRestaurant, isWithinDeliveryZone, onGetLocation, gettingLocation }) {
  const storeName = profile?.vendor_store_name || 'Restaurant';
  const logo = profile?.vendor_logo_url;
  const cartCount = (cart || []).length;

  const bg =
    variant === 'gradient'
      ? `linear-gradient(to right, var(--of-color-primary), var(--of-color-accent))`
      : variant === 'solid_band'
        ? 'var(--of-color-header-bg)'
        : 'var(--of-color-header-bg)';

  const fg = 'var(--of-color-header-fg)';

  const renderCart = (
    <button
      onClick={onShowCheckout}
      disabled={!isStoreOpen || cartCount === 0}
      className="flex items-center justify-center shadow-lg"
      style={{
        background: 'var(--of-color-primary)',
        color: 'var(--of-color-on-primary)',
        borderRadius: 'var(--of-radius-button)',
        padding: '8px 14px',
        opacity: (!isStoreOpen || cartCount === 0) ? 0.5 : 1,
      }}
    >
      <ShoppingCart className="w-4 h-4 mr-2" />
      {cartCount}
    </button>
  );

  const renderLogo = logo && (
    <img
      src={logo}
      alt={storeName}
      style={{
        width: variant === 'minimal' ? 32 : 56,
        height: variant === 'minimal' ? 32 : 56,
        objectFit: 'cover',
        borderRadius: 'var(--of-radius-image)',
      }}
    />
  );

  if (variant === 'minimal') {
    return (
      <div style={{ background: bg, color: fg, padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontFamily: 'var(--of-font-body)' }}>
        <div className="flex items-center gap-2 min-w-0">
          {renderLogo}
          <span style={{ fontFamily: 'var(--of-font-display)', fontWeight: 'var(--of-font-weight-display)', fontSize: 'var(--of-text-lg)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{storeName}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onGetLocation && (
            <button onClick={onGetLocation} disabled={gettingLocation} style={{ background: 'var(--of-color-card)', color: 'var(--of-color-text)', borderRadius: 'var(--of-radius-button)', padding: '6px 10px', fontSize: 'var(--of-text-sm)' }}>
              <MapPin className="w-4 h-4 inline mr-1" />
              {gettingLocation ? '…' : 'Location'}
            </button>
          )}
          {renderCart}
        </div>
      </div>
    );
  }

  if (variant === 'split') {
    return (
      <div style={{ background: bg, color: fg, fontFamily: 'var(--of-font-body)' }}>
        <div className="flex flex-col md:flex-row md:items-center" style={{ minHeight: 160 }}>
          <div className="flex-1 min-h-[120px] md:min-h-[160px] relative" style={{ background: profile?.vendor_header_bg_image ? `url(${profile.vendor_header_bg_image})` : 'var(--of-color-primary)', backgroundSize: 'cover', backgroundPosition: 'center' }}>
            <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${(design?.hero_overlay_opacity ?? 0) / 100})` }} />
          </div>
          <div className="flex-1 p-6 flex flex-col justify-center gap-2">
            <div className="flex items-center gap-3">
              {renderLogo}
              <h1 style={{ fontFamily: 'var(--of-font-display)', fontWeight: 'var(--of-font-weight-display)', fontSize: 'var(--of-text-2xl)', margin: 0 }}>{storeName}</h1>
            </div>
            {profile?.vendor_location?.address && (
              <p style={{ color: 'var(--of-color-header-fg)', fontSize: 'var(--of-text-sm)', opacity: 0.85 }} className="flex items-center gap-1">
                <MapPin className="w-4 h-4" /> {profile.vendor_location.address}
              </p>
            )}
            <div className="flex items-center gap-2">
              {onGetLocation && (
                <button onClick={onGetLocation} disabled={gettingLocation} style={{ background: 'var(--of-color-card)', color: 'var(--of-color-text)', borderRadius: 'var(--of-radius-button)', padding: '6px 12px', fontSize: 'var(--of-text-sm)' }}>
                  <MapPin className="w-4 h-4 inline mr-1" /> {gettingLocation ? 'Locating…' : 'My Location'}
                </button>
              )}
              {customerLocation && distanceFromRestaurant !== null && (
                <span style={{ background: isWithinDeliveryZone ? 'var(--of-color-success)' : 'var(--of-color-accent)', color: '#fff', borderRadius: 'var(--of-radius-chip)', padding: '4px 10px', fontSize: 'var(--of-text-xs)' }} className="flex items-center gap-1">
                  <Navigation className="w-3 h-3" /> {distanceFromRestaurant.toFixed(1)} km
                </span>
              )}
              {renderCart}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // solid_band & gradient — full-width coloured band with logo + name inside.
  return (
    <div style={{ background: bg, color: fg, fontFamily: 'var(--of-font-body)', padding: '24px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div className="flex items-center gap-3 min-w-0">
        {renderLogo}
        <h1 style={{ fontFamily: 'var(--of-font-display)', fontWeight: 'var(--of-font-weight-display)', fontSize: 'var(--of-text-2xl)', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{storeName}</h1>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onGetLocation && (
          <button onClick={onGetLocation} disabled={gettingLocation} style={{ background: 'var(--of-color-card)', color: 'var(--of-color-text)', borderRadius: 'var(--of-radius-button)', padding: '6px 12px', fontSize: 'var(--of-text-sm)' }}>
            <MapPin className="w-4 h-4 inline mr-1" /> {gettingLocation ? 'Locating…' : 'My Location'}
          </button>
        )}
        {renderCart}
      </div>
    </div>
  );
}