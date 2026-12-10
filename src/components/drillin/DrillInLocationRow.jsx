import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import RestaurantRouteMap from '@/components/map/RestaurantRouteMap';
import { reverseGeocodeCity } from '@/lib/menuUtils';
import DeliveryAreaNotice from '@/components/menu/DeliveryAreaNotice';

// Drill-In home screen row under the hero card: the customer's location on one
// end and the restaurant distance on the other. Tapping the distance card
// opens a route map (customer → restaurant) using the shared DeliveryMap
// (OpenStreetMap + OSRM road route). Self-hides when the vendor has no map
// pin; the vendor can also turn the whole row off via
// design.drillin_show_location_row.

const toRad = (deg) => (deg * Math.PI) / 180;

function haversineKm(a, b) {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export default function DrillInLocationRow({ profile, previewMode = false, brandColor, outsideDeliveryArea = false }) {
  const vendorLoc = profile?.vendor_location;
  const hasVendorLoc = !!(vendorLoc && typeof vendorLoc.lat === 'number' && typeof vendorLoc.lng === 'number');

  const [coords, setCoords] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | locating | ready | denied
  const [mapOpen, setMapOpen] = useState(false);
  // City name for the card's label — a coordinate pair alone tells the customer
  // nothing, and "Your Location / Location detected" reads as unfinished.
  const [city, setCity] = useState(null);

  const requestLocation = useCallback(() => new Promise((resolve) => {
    if (previewMode || typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('denied');
      resolve(null);
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(c);
        setStatus('ready');
        resolve(c);
      },
      () => { setStatus('denied'); resolve(null); },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 },
    );
  }), [previewMode]);

  // Auto-detect once on mount (cached position) so the cards are useful
  // without requiring a tap first.
  useEffect(() => {
    if (hasVendorLoc && status === 'idle') requestLocation();
  }, [hasVendorLoc, status, requestLocation]);

  useEffect(() => {
    if (!coords) return undefined;
    let cancelled = false;
    reverseGeocodeCity(coords.lat, coords.lng).then((name) => {
      if (!cancelled && name) setCity(name);
    });
    return () => { cancelled = true; };
  }, [coords]);

  if (!hasVendorLoc) return null;

  const distanceKm = coords ? haversineKm(coords, vendorLoc) : null;

  const openMap = async () => {
    // A tap is a user gesture, so this is also where a previously-denied
    // browser location permission can be re-requested.
    const c = coords || (await requestLocation());
    if (c) setMapOpen(true);
  };

  const cardStyle = {
    borderRadius: 14,
    border: '1px solid var(--of-color-border, rgba(0,0,0,0.08))',
    background: 'var(--of-color-card, rgba(255,255,255,0.92))',
  };

  const locationLabel = city || 'Your Location';
  const locationStatus = status === 'ready'
    ? (city ? 'Your location' : 'Location detected')
    : status === 'locating'
      ? 'Detecting…'
      : status === 'denied'
        ? 'Tap distance card to enable'
        : '—';

  return (
    <>
      <div className="flex items-stretch gap-2 mt-3">
        {/* Customer location — left end */}
        <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2" style={cardStyle}>
          <MapPin className="w-4 h-4 shrink-0" style={{ color: 'var(--of-color-primary)' }} />
          <div className="min-w-0">
            <p className="text-[11px] leading-tight font-semibold truncate" style={{ color: 'var(--of-color-text)' }}>{locationLabel}</p>
            <p className="text-[10px] truncate" style={{ color: 'var(--of-color-text-muted)' }}>{locationStatus}</p>
          </div>
        </div>

        {/* Restaurant distance — right end; tap opens the route map */}
        <button
          type="button"
          onClick={openMap}
          className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 text-left active:scale-[0.98] transition"
          style={cardStyle}
        >
          <Navigation className="w-4 h-4 shrink-0" style={{ color: 'var(--of-color-accent)' }} />
          <div className="min-w-0">
            <p className="text-[11px] leading-tight font-semibold" style={{ color: 'var(--of-color-text)' }}>
              {distanceKm != null
                ? `${distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm)} km away`
                : 'Get Directions'}
            </p>
            <p className="text-[10px]" style={{ color: 'var(--of-color-text-muted)' }}>Tap for route map</p>
          </div>
        </button>
      </div>

      {outsideDeliveryArea && <DeliveryAreaNotice className="mt-2" />}

      <Dialog open={mapOpen} onOpenChange={setMapOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Route to {profile?.vendor_store_name || 'restaurant'}</DialogTitle>
          </DialogHeader>
          {coords && (
            <RestaurantRouteMap
              restaurantLocation={vendorLoc}
              customerLocation={coords}
              restaurantName={profile?.vendor_store_name}
              customerLabel="Your current location"
              brandColor={brandColor || '#2E6BE6'}
              height={280}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}