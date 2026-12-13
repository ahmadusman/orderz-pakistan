import React from 'react';
import { MapPin, ChevronDown, Heart } from 'lucide-react';
import ClassicDesign1WelcomeStrip from './ClassicDesign1WelcomeStrip';

// Classic Design 1 — brand header: logo badge + "Deliver to" location + saved
// toggle. The header ENDS here: the vendor's banners live further down the page
// (below Deals & Offers — see ClassicDesign1Banners), so the brand gradient and
// the customer's address stay uncluttered. Everything brand-coloured comes from
// --brand / --brand-2, so changing the vendor's primary colour reskins it.

export default function ClassicDesign1Header({
  profile, address, locating = false, saved, onToggleSaved, design = {}, onOpenDirections, onOpenLocation,
  user, vendorId,
}) {
  const storeName = profile?.vendor_store_name || 'Restaurant';
  const monogram = storeName.trim().charAt(0).toUpperCase() || 'R';
  // The restaurant's own address is the tap target for the directions pop-up —
  // distinct from the "Deliver to" line above, which is the customer's address.
  const storeAddress = profile?.vendor_location?.address || '';
  const canShowDirections = !!onOpenDirections
    && (!!storeAddress || typeof profile?.vendor_location?.lat === 'number');

  return (
    <div
      style={{
        background: 'linear-gradient(160deg, var(--brand), var(--brand-2))',
        color: 'var(--on-brand)',
        padding: '14px 16px 18px',
      }}
    >
      <div className="flex items-center gap-3">
        <div
          className="vlogo"
          style={{
            width: 40, height: 40, borderRadius: '50%', background: '#fff',
            overflow: 'hidden', flexShrink: 0, display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}
        >
          {profile?.vendor_logo_url ? (
            <img src={profile.vendor_logo_url} alt={storeName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <span style={{ color: 'var(--brand)', fontWeight: 800, fontSize: 16 }}>{monogram}</span>
          )}
        </div>

        {/* The customer's delivery location — tappable to set / change it.
            Reads only customer location state: never the restaurant's address. */}
        <button
          type="button"
          onClick={onOpenLocation}
          className="min-w-0 flex-1 text-left"
          aria-label={address ? `Deliver to ${address}. Change delivery location` : 'Set your delivery location'}
        >
          <p style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: 0.4, opacity: 0.85, textTransform: 'uppercase' }}>
            Deliver to
          </p>
          <p className="flex items-center gap-1" style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.35 }}>
            <MapPin size={13} style={{ flexShrink: 0 }} />
            <span className="truncate" style={address ? undefined : { opacity: 0.9, fontWeight: 600 }}>
              {address || (locating ? 'Finding your location…' : 'Set your location')}
            </span>
            <ChevronDown size={13} style={{ flexShrink: 0, opacity: 0.85 }} />
          </p>
        </button>

        <button
          type="button"
          onClick={onToggleSaved}
          aria-label={saved ? 'Remove from saved restaurants' : 'Save this restaurant'}
          aria-pressed={saved}
          style={{
            width: 36, height: 36, borderRadius: '50%', flexShrink: 0, border: 'none',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: saved ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.18)',
            color: saved ? 'var(--brand)' : 'var(--on-brand)',
          }}
        >
          <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Directions tap target, right under the vendor identity */}
      {canShowDirections && (
        <button
          type="button"
          onClick={onOpenDirections}
          className="mt-2 flex max-w-full items-center gap-1.5 active:scale-[0.99] transition"
          style={{
            borderRadius: 999,
            padding: '5px 10px',
            background: 'rgba(255,255,255,0.18)',
            color: 'var(--on-brand)',
            border: 'none',
            maxWidth: '100%',
          }}
          aria-label={`Directions to ${storeName}`}
        >
          <MapPin size={12} style={{ flexShrink: 0 }} />
          <span className="truncate" style={{ fontSize: 11.5, fontWeight: 600 }}>
            {storeAddress || storeName}
          </span>
          <span style={{ fontSize: 11.5, opacity: 0.7 }}>·</span>
          <span style={{ fontSize: 11.5, fontWeight: 700, flexShrink: 0, textDecoration: 'underline' }}>
            Directions
          </span>
        </button>
      )}

      {/* Vendor welcome strip — sits between the address row and the search
          bar, inside the brand gradient, so it follows the theme and the
          header's own side gutter. Hides itself when off/empty. */}
      <ClassicDesign1WelcomeStrip design={design} user={user} vendorId={vendorId} />
    </div>
  );
}