import React from 'react';
import { LocationMap } from '@/components/webmenu/WebMenuParts';

// The vendor's delivery area, shared by the shell-based Classic designs: the
// store pin plus its active DeliveryZone shapes, at a compact 220px. Renders
// only when the store has coordinates AND at least one active zone, so a
// vendor without delivery never gets an empty map block.
export default function ClassicShellLocationBlock({ profile, zones = [], customerLocation }) {
  const loc = profile?.vendor_location;
  const activeZones = (zones || []).filter((z) => z && z.is_active !== false);
  if (!loc || typeof loc.lat !== 'number' || !activeZones.length) return null;

  const customer = customerLocation && typeof customerLocation.lat === 'number' ? customerLocation : null;

  return (
    <section style={{ padding: '14px 16px 0' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
        <p style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--c1-ink)' }}>Delivery area</p>
        {loc.address && (
          <span
            style={{
              fontSize: 11, color: 'var(--c1-soft)', maxWidth: '62%',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}
          >
            {loc.address}
          </span>
        )}
      </div>
      <LocationMap
        restaurantLoc={loc}
        restaurantName={profile?.vendor_store_name}
        customerLoc={customer}
        zones={activeZones}
        heightClass="h-[220px]"
      />
    </section>
  );
}