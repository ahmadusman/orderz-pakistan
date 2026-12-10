import { useEffect, useRef, useState } from 'react';
import { geocodeAreaAddress, isLocationInDeliveryArea } from '@/lib/deliveryArea';

/**
 * Live delivery-area check for the address a customer is entering.
 *
 * Resolution order, per address change:
 *   1. Coordinates the customer already has (GPS, a saved address) — no network.
 *   2. The typed address, forward-geocoded (debounced) — so an address typed by
 *      hand is checked exactly like a GPS position.
 *
 * `outsideArea` stays false while nothing can be resolved: an address we cannot
 * place is never reported as out of area.
 *
 * Returns { areaLocation, outsideArea, checking }.
 */
export default function useDeliveryAreaCheck({ profile, zones, address, location }) {
  const lat = Number.isFinite(location?.lat) ? location.lat : null;
  const lng = Number.isFinite(location?.lng) ? location.lng : null;
  const text = String(address || '').trim();

  // The address text that belongs to the current coordinates. Anything typed
  // afterwards is the customer's own correction and must be re-checked.
  const addressAtLocationRef = useRef('');
  const [resolved, setResolved] = useState(lat != null && lng != null ? { lat, lng } : null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (lat != null && lng != null) addressAtLocationRef.current = text;
    // Snapshot only when the coordinates change — `text` is intentionally read
    // but not depended on, so editing the address does not overwrite the snapshot.
  }, [lat, lng]);

  const typedSinceLocation = text !== addressAtLocationRef.current;

  useEffect(() => {
    if (lat != null && lng != null && !typedSinceLocation) {
      setResolved({ lat, lng });
      setChecking(false);
      return undefined;
    }
    if (text.length < 6) {
      setResolved(null);
      setChecking(false);
      return undefined;
    }
    let cancelled = false;
    setChecking(true);
    const timer = setTimeout(async () => {
      const loc = await geocodeAreaAddress(text);
      if (cancelled) return;
      setResolved(loc);
      setChecking(false);
    }, 700);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [text, lat, lng, typedSinceLocation]);

  const outsideArea = resolved ? !isLocationInDeliveryArea(profile, zones, resolved) : false;

  return { areaLocation: resolved, outsideArea, checking };
}