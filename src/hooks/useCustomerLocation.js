import { useCallback, useEffect, useRef, useState } from 'react';

// Single source of truth for WHERE THE CUSTOMER IS.
//
// The Classic Design 1 header's "Deliver to" line and the directions pop-up's
// customer pin both read this one hook, so they can never disagree. The value is
// the CUSTOMER's location: what they typed at checkout, what they set from the
// header, or their geolocated position — never the vendor's stored address.
//
// Persisted per device so it survives a revisit. Geolocation uses
// { enableHighAccuracy: true } and is reverse-geocoded to a readable address;
// a typed address is forward-geocoded to coordinates for the map pin.

const STORAGE_KEY = 'of_customer_location';
const NOMINATIM = 'https://nominatim.openstreetmap.org';

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value.address !== 'string' || !value.address.trim()) return null;
    return {
      address: value.address,
      lat: typeof value.lat === 'number' ? value.lat : null,
      lng: typeof value.lng === 'number' ? value.lng : null,
    };
  } catch {
    return null;
  }
}

function persist(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* storage unavailable — the location still works for this visit */
  }
}

// Turn Nominatim's structured address into one short line
// ("12 Main St, Toronto") instead of its very long display_name.
function formatAddress(data) {
  const a = data?.address || {};
  const line1 = [a.house_number, a.road || a.pedestrian].filter(Boolean).join(' ');
  const line2 = a.neighbourhood || a.suburb || a.city_district
    || a.city || a.town || a.village || a.municipality || a.county || '';
  const parts = [line1, line2].filter(Boolean);
  if (parts.length) return parts.join(', ');
  const fallback = (data?.display_name || '').split(',').slice(0, 3).map((s) => s.trim());
  return fallback.filter(Boolean).join(', ');
}

async function reverseGeocode(lat, lng) {
  const res = await fetch(`${NOMINATIM}/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`);
  if (!res.ok) return '';
  return formatAddress(await res.json());
}

async function forwardGeocode(query) {
  const res = await fetch(`${NOMINATIM}/search?format=jsonv2&q=${encodeURIComponent(query)}&limit=1&addressdetails=1`);
  if (!res.ok) return null;
  const data = await res.json();
  if (!Array.isArray(data) || !data[0]) return null;
  const lat = parseFloat(data[0].lat);
  const lng = parseFloat(data[0].lon);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return { lat, lng, label: formatAddress(data[0]) || query };
}

export default function useCustomerLocation({ seedAddress = '', auto = false } = {}) {
  const [location, setLocation] = useState(readStored);
  const [status, setStatus] = useState(() => (readStored() ? 'ready' : 'idle'));
  const [searching, setSearching] = useState(false);
  const locationRef = useRef(location);
  locationRef.current = location;
  const lastSeed = useRef('');
  const autoTried = useRef(false);

  const save = useCallback((next) => {
    const clean = {
      address: (next.address || '').trim(),
      lat: typeof next.lat === 'number' ? next.lat : null,
      lng: typeof next.lng === 'number' ? next.lng : null,
    };
    if (!clean.address) return;
    persist(clean);
    setLocation(clean);
    setStatus('ready');
  }, []);

  // The address the customer typed into checkout IS their delivery location, so
  // it seeds this until they set a different one from the header.
  useEffect(() => {
    const text = (seedAddress || '').trim();
    if (!text || text === lastSeed.current) return;
    lastSeed.current = text;
    if (locationRef.current?.address === text) return;
    const next = { address: text, lat: null, lng: null };
    persist(next);
    setLocation(next);
    setStatus('ready');
  }, [seedAddress]);

  const requestLocation = useCallback(() => new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('denied');
      resolve(false);
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let address = '';
        try {
          address = await reverseGeocode(lat, lng);
        } catch {
          address = '';
        }
        save({ address: address || 'Current location', lat, lng });
        resolve(true);
      },
      () => {
        setStatus('denied');
        resolve(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }), [save]);

  // Opening the app checks the customer's location on its own — no tap needed.
  // Only when nothing is known yet: a saved (or checkout) address is never
  // replaced behind the customer's back, and a refusal is not retried.
  useEffect(() => {
    if (!auto || autoTried.current) return;
    autoTried.current = true;
    if (locationRef.current?.address) return;
    if ((seedAddress || '').trim()) return;
    requestLocation();
  }, [auto, seedAddress, requestLocation]);

  const searchAddress = useCallback(async (query) => {
    const q = (query || '').trim();
    if (!q) return false;
    setSearching(true);
    try {
      const found = await forwardGeocode(q);
      if (!found) {
        setStatus('error');
        return false;
      }
      save({ address: found.label, lat: found.lat, lng: found.lng });
      return true;
    } catch {
      setStatus('error');
      return false;
    } finally {
      setSearching(false);
    }
  }, [save]);

  // Coordinates for a typed address, so the map pin matches the "Deliver to"
  // text even when the address never came from the device's GPS.
  const ensureCoords = useCallback(async () => {
    const current = locationRef.current;
    if (!current?.address || typeof current.lat === 'number') return;
    try {
      const found = await forwardGeocode(current.address);
      if (found) save({ address: current.address, lat: found.lat, lng: found.lng });
    } catch {
      /* no pin — the pop-up still shows the restaurant info */
    }
  }, [save]);

  const clear = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setLocation(null);
    setStatus('idle');
  }, []);

  return {
    address: location?.address || '',
    coords: typeof location?.lat === 'number' && typeof location?.lng === 'number'
      ? { lat: location.lat, lng: location.lng }
      : null,
    hasAddress: !!location?.address,
    status,
    locating: status === 'locating',
    searching,
    requestLocation,
    searchAddress,
    ensureCoords,
    clear,
  };
}

/** Coordinates already known on this device (a location the customer picked or
 *  typed), for screens that only need distances. Reads storage only — it never
 *  requests the device position and never saves anything. */
export function storedCustomerCoords() {
  const stored = readStored();
  return typeof stored?.lat === 'number' && typeof stored?.lng === 'number'
    ? { lat: stored.lat, lng: stored.lng }
    : null;
}

/** Best-effort coordinates for a typed address — the profile's address editor
 *  uses it so a saved address carries a map pin like one picked at checkout. */
export async function geocodeAddressText(query) {
  const text = String(query || '').trim();
  if (!text) return null;
  try {
    return await forwardGeocode(text);
  } catch {
    return null;
  }
}