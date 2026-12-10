import React from 'react';
import { MapPin, Navigation } from 'lucide-react';
import DeliveryMap from '@/components/checkout/DeliveryMap';

// Right rail for the two-column ("sidebar_rail") menu layout. Token-driven via
// card_style (--of-color-card / --of-color-card-border / --of-radius-card /
// --of-shadow-card).
//
// When cart_style is 'floating_fab' or 'bottom_bar' the cart lives elsewhere,
// so the rail collapses to the MAP ONLY (the cart summary `children` is hidden).
//
// Returns null when right_rail is 'none' (the Midnight default), so the classic
// single-column menu renders exactly as today.
//
// Responsive behaviour is opt-in via the parent layout; this component is
// mobile-first and the sidebar_list → horizontal scroller / rail → bottom-sheet
// breakpoints are applied by the surrounding grid in CustomerMenu. Here the
// rail is a simple sticky aside on lg and in-flow on mobile.
export default function RightRail({
  rightRail,        // 'none' | 'sidebar_rail'
  cartStyle,        // 'header_button' | 'floating_fab' | 'bottom_bar'
  profile,
  customerLocation,
  distanceFromRestaurant,
  isWithinDeliveryZone,
  children,         // optional cart summary (omitted when map-only)
}) {
  if (!rightRail || rightRail === 'none') return null;

  const mapOnly = cartStyle === 'floating_fab' || cartStyle === 'bottom_bar';

  const card = {
    background: 'var(--of-color-card)',
    border: '1px solid var(--of-color-card-border)',
    borderRadius: 'var(--of-radius-card)',
    boxShadow: 'var(--of-shadow-card)',
    padding: '16px',
    color: 'var(--of-color-body)',
  };

  return (
    <aside className="w-full lg:sticky lg:top-2" style={card} data-of-rail="" data-of-map-only={mapOnly ? 'true' : 'false'}>
      {!mapOnly && children}

      <div className="space-y-2" style={{ fontSize: 'var(--of-fs-body)' }}>
        {profile?.vendor_location?.address && (
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 mt-0.5" style={{ color: 'var(--of-color-primary)' }} />
            <span>{profile.vendor_location.address}</span>
          </div>
        )}
        {customerLocation && distanceFromRestaurant != null && (
          <div className="flex items-center gap-2">
            <Navigation
              className="w-4 h-4"
              style={{ color: isWithinDeliveryZone ? 'var(--of-color-success)' : 'var(--of-color-accent)' }}
            />
            <span>{distanceFromRestaurant.toFixed(1)} km away</span>
          </div>
        )}
      </div>

      {profile?.vendor_location && (
        <div
          className="mt-3 overflow-hidden"
          style={{ border: '1px solid var(--of-color-card-border)', borderRadius: 'var(--of-radius-card)' }}
        >
          <DeliveryMap
            restaurantLocation={profile.vendor_location}
            deliveryLocation={customerLocation}
            restaurantName={profile.vendor_store_name}
          />
        </div>
      )}
    </aside>
  );
}