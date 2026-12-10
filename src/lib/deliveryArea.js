// Delivery-area rules shared by every customer surface.
//
// ONE definition of "inside the delivery area" for the mobile app and the web
// menu, mirroring base44/shared/orderPricing.ts: named DeliveryZone records
// replace the legacy single radius/polygon, and an address is deliverable
// inside ANY active zone. The server re-checks with the same rules — these
// predicates only drive the UI, never the money.

import { base44 } from '@/api/base44Client';
import { calculateDistance, isPointInPolygon } from '@/lib/menuUtils';

export const OUT_OF_AREA_MESSAGE = "You're outside this restaurant's delivery area.";

export const PREPAID_REQUIRED_MESSAGE =
  'Outside our delivery area, pickup and scheduled orders must be paid in advance.';

export const NO_PREPAY_MESSAGE =
  "This restaurant doesn't offer online prepayment, so pickup and scheduled orders aren't available from outside its delivery area.";

// Methods that settle BEFORE the food is handed over. Cash and card-on-delivery
// are pay-at-store and are never offered to an out-of-area customer.
const PAY_AT_STORE = new Set(['cash', 'card_on_delivery']);

export function isPrepaidMethod(method) {
  return !PAY_AT_STORE.has(String(method || '').toLowerCase());
}

/** Active named zones, or [] when the vendor has none (legacy config applies). */
export function activeDeliveryZones(zones) {
  return (Array.isArray(zones) ? zones : []).filter((z) => z && z.is_active !== false);
}

/**
 * Is this point inside the vendor's delivery area? Unknown coordinates are
 * treated as inside — the UI must never accuse a customer we cannot locate.
 */
export function isLocationInDeliveryArea(profile, zones, location) {
  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return true;

  const named = activeDeliveryZones(zones);
  if (named.length > 0) {
    return named.some((zone) => {
      if (zone.zone_type === 'polygon') {
        return (zone.polygon?.length || 0) >= 3 && isPointInPolygon([location.lat, location.lng], zone.polygon);
      }
      const cLat = typeof zone.center_lat === 'number' ? zone.center_lat : profile?.vendor_location?.lat;
      const cLng = typeof zone.center_lng === 'number' ? zone.center_lng : profile?.vendor_location?.lng;
      if (!Number.isFinite(cLat) || !Number.isFinite(cLng)) return false;
      return calculateDistance(cLat, cLng, location.lat, location.lng) <= (zone.radius_km || 5);
    });
  }

  const store = profile?.vendor_location;
  if (!store || !Number.isFinite(store.lat) || !Number.isFinite(store.lng)) return true;

  if (profile.vendor_delivery_zone_type === 'polygon' && (profile.vendor_delivery_zone_polygon?.length || 0) >= 3) {
    return isPointInPolygon([location.lat, location.lng], profile.vendor_delivery_zone_polygon);
  }
  return calculateDistance(store.lat, store.lng, location.lat, location.lng) <= (profile.vendor_delivery_radius || 5);
}

/** Prepaid methods this vendor actually offers (square / stripe / paypal / transfer). */
export function prepaidMethodsOffered(profile) {
  const pm = profile?.vendor_payment_methods || {};
  return ['square', 'stripe', 'paypal', 'payfast', 'bank_transfer'].filter((key) => pm[key]?.enabled);
}

// One geocode per distinct address, shared across surfaces — a customer
// correcting their address one character at a time must not hammer the service.
const GEOCODE_CACHE = new Map();

/** Forward-geocode a typed address to { lat, lng }, or null when it cannot be resolved. */
export async function geocodeAreaAddress(address) {
  const text = String(address || '').trim();
  if (text.length < 6) return null;
  const key = text.toLowerCase();
  if (GEOCODE_CACHE.has(key)) return GEOCODE_CACHE.get(key);
  try {
    const res = await base44.functions.invoke('geocodeAddress', { address: text });
    const data = res?.data ?? res;
    const loc = data?.success && Number.isFinite(data.lat) && Number.isFinite(data.lng)
      ? { lat: data.lat, lng: data.lng }
      : null;
    GEOCODE_CACHE.set(key, loc);
    return loc;
  } catch {
    return null;
  }
}