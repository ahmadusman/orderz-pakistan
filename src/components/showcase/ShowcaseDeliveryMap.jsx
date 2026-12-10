import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { LocationMap } from '@/components/webmenu/WebMenuParts';

// Showcase delivery-area block: the store marker plus its delivery coverage.
// Coverage comes from the vendor's active DeliveryZone records (radius or
// polygon); a store that only carries a single delivery radius on its profile
// gets one circle drawn from that radius instead. A store saved with an address
// but no coordinates is geocoded once so the map can still appear — if that
// lookup is unavailable the block falls back to showing the address alone.
export default function ShowcaseDeliveryMap({ profile, zones = [] }) {
  const stored = profile?.vendor_location || {};
  const address = stored.address || '';
  const hasCoords = typeof stored.lat === 'number' && typeof stored.lng === 'number';

  const [coords, setCoords] = useState(hasCoords ? { lat: stored.lat, lng: stored.lng } : null);
  const [status, setStatus] = useState(hasCoords || !address ? 'ready' : 'loading');

  useEffect(() => {
    if (hasCoords) {
      setCoords({ lat: stored.lat, lng: stored.lng });
      setStatus('ready');
      return;
    }
    if (!address) {
      setCoords(null);
      setStatus('ready');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    base44.functions
      .invoke('geocodeAddress', { address })
      .then((res) => {
        const geo = res?.data || {};
        const lat = Number(geo.lat);
        const lng = Number(geo.lng);
        if (cancelled) return;
        if (geo.success !== false && Number.isFinite(lat) && Number.isFinite(lng)) {
          setCoords({ lat, lng });
          setStatus('ready');
        } else {
          setStatus('unavailable');
        }
      })
      .catch(() => { if (!cancelled) setStatus('unavailable'); });
    return () => { cancelled = true; };
  }, [hasCoords, address, stored.lat, stored.lng]);

  const active = (zones || []).filter((z) => z && z.is_active !== false);
  const radius = Number(profile?.vendor_delivery_radius);
  const drawn = active.length
    ? active
    : (Number.isFinite(radius) && radius > 0
      ? [{ id: 'store-radius', radius_km: radius, is_active: true }]
      : []);

  if (!coords && !address) return null;

  return (
    <section className="max-w-6xl mx-auto px-6 pt-10">
      <div className="flex items-end justify-between gap-4 mb-3">
        <h2 className="text-xl sm:text-2xl font-bold text-gray-900">Delivery area</h2>
        {address ? (
          <span className="flex items-center gap-1.5 text-sm text-gray-500">
            <MapPin className="w-4 h-4" />
            {address}
          </span>
        ) : null}
      </div>
      {coords ? (
        <LocationMap
          restaurantLoc={coords}
          restaurantName={profile?.vendor_store_name}
          zones={drawn}
          heightClass="h-80"
        />
      ) : status === 'loading' ? (
        <div className="h-80 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center text-sm text-gray-400">
          Loading map…
        </div>
      ) : (
        <div className="rounded-xl border border-gray-200 bg-gray-50 flex items-center gap-2 px-5 py-6 text-sm text-gray-600">
          <MapPin className="w-4 h-4 text-gray-400" />
          {address}
        </div>
      )}
    </section>
  );
}