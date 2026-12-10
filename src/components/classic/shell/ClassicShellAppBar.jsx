import React from 'react';
import { MapPin, ChevronDown, ShoppingBag, UserRound } from 'lucide-react';

// Shared app bar for the shell-based Classic designs: the store logo, the
// "Delivery From <address>" pill (the customer's location — tap to set or
// change it) and the cart with its item count.
export default function ClassicShellAppBar({
  storeName, logoUrl, address, locating = false, cartCount = 0, onOpenLocation, onShowCheckout, onOpenProfile,
}) {
  const monogram = (storeName || 'R').trim().charAt(0).toUpperCase() || 'R';
  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
        backgroundColor: '#fff', borderBottom: '1px solid #eff0f2',
      }}
    >
      <div
        style={{
          width: 38, height: 38, borderRadius: '50%', overflow: 'hidden', flexShrink: 0,
          backgroundColor: 'var(--c1-chip)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        {logoUrl ? (
          <img src={logoUrl} alt={storeName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <span style={{ fontWeight: 800, color: 'var(--brand)', fontSize: 15 }}>{monogram}</span>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenLocation}
        style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', padding: 0 }}
        aria-label={address ? `Delivering to ${address}. Change delivery location` : 'Set your delivery location'}
      >
        <span style={{ display: 'block', fontSize: 9.5, fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase', color: 'var(--c1-soft)' }}>
          Delivery from
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 700, color: 'var(--c1-ink)' }}>
          <MapPin size={13} style={{ flexShrink: 0, color: 'var(--brand)' }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {address || (locating ? 'Finding your location…' : 'Set your location')}
          </span>
          <ChevronDown size={13} style={{ flexShrink: 0, color: 'var(--c1-soft)' }} />
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenProfile}
        aria-label="My profile"
        style={{
          width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
          border: 'none', backgroundColor: 'var(--c1-chip)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <UserRound size={18} style={{ color: 'var(--c1-ink)' }} />
      </button>

      <button
        type="button"
        onClick={onShowCheckout}
        aria-label={cartCount > 0 ? `Cart, ${cartCount} items` : 'Cart'}
        style={{
          position: 'relative', width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
          border: 'none', backgroundColor: 'var(--c1-chip)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <ShoppingBag size={18} style={{ color: 'var(--c1-ink)' }} />
        {cartCount > 0 && (
          <span
            style={{
              position: 'absolute', top: -3, right: -3, minWidth: 17, height: 17, borderRadius: 999,
              backgroundColor: 'var(--brand)', color: 'var(--on-brand)', fontSize: 10, fontWeight: 800,
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px',
            }}
          >
            {cartCount}
          </span>
        )}
      </button>
    </div>
  );
}