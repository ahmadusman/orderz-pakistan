import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// The ONE route map of the app. Extracted from the Drill-In home's route dialog
// so Drill-In and the Classic Design 1 "directions" pop-up render exactly the
// same map — same provider (OpenStreetMap tiles), same routing service (OSRM),
// no extra keys or integrations.
//
// It draws the restaurant pin, the customer's real position (only ever passed in
// by the caller, never guessed), the road route between them, and the distance /
// ETA chips. Callers that have no customer position yet can pass none: the map
// then shows the restaurant alone.

const DEFAULT_BRAND = '#2E6BE6';

// A coloured teardrop pin. Built as a divIcon so the brand colour can be passed
// in at runtime (an <L.Icon> needs a static image URL).
function pinIcon(color, kind) {
  const glyph = kind === 'store'
    ? '<path d="M7 12h12l1-3H6l1 3Zm1 1v7h10v-7" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>'
    : '<circle cx="13.5" cy="12.5" r="3.2" fill="#fff"/>';
  return L.divIcon({
    className: 'of-map-pin',
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 27 38">
      <path d="M13.5 0C6 0 0 6 0 13.5 0 23 13.5 38 13.5 38S27 23 27 13.5C27 6 21 0 13.5 0Z" fill="${color}"/>
      ${glyph}
    </svg>`,
    iconSize: [30, 40],
    iconAnchor: [15, 38],
    popupAnchor: [0, -34],
  });
}

function hasPoint(p) {
  return !!p && typeof p.lat === 'number' && typeof p.lng === 'number';
}

// Keeps both pins in frame whenever either one moves.
function FitBounds({ points }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 15, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds, { padding: [34, 34], maxZoom: 16, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return null;
}

export default function RestaurantRouteMap({
  restaurantLocation,
  customerLocation = null,
  restaurantName = 'Restaurant',
  customerLabel = 'Your location',
  brandColor = DEFAULT_BRAND,
  height = 230,
}) {
  const [route, setRoute] = useState(null);
  const [distanceKm, setDistanceKm] = useState(null);
  const [durationMin, setDurationMin] = useState(null);
  const [loading, setLoading] = useState(false);

  const store = hasPoint(restaurantLocation) ? restaurantLocation : null;
  const me = hasPoint(customerLocation) ? customerLocation : null;

  const markers = useMemo(() => {
    const icons = { store: pinIcon(brandColor, 'store'), me: pinIcon('#111827', 'me') };
    return icons;
  }, [brandColor]);

  const storeKey = store ? `${store.lat},${store.lng}` : '';
  const meKey = me ? `${me.lat},${me.lng}` : '';

  useEffect(() => {
    if (!store || !me) {
      setRoute(null);
      setDistanceKm(null);
      setDurationMin(null);
      return undefined;
    }
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${me.lng},${me.lat};${store.lng},${store.lat}?overview=full&geometries=geojson`,
        );
        const data = await res.json();
        if (cancelled) return;
        const best = data?.routes?.[0];
        if (best?.geometry?.coordinates?.length) {
          setRoute(best.geometry.coordinates.map(([lng, lat]) => [lat, lng]));
          setDistanceKm(best.distance / 1000);
          setDurationMin(Math.max(1, Math.ceil(best.duration / 60)));
        } else {
          setRoute([[me.lat, me.lng], [store.lat, store.lng]]);
        }
      } catch {
        if (!cancelled) setRoute([[me.lat, me.lng], [store.lat, store.lng]]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey, meKey]);

  if (!store) {
    return (
      <div
        className="w-full flex items-center justify-center rounded-2xl bg-slate-100 text-slate-500 text-sm"
        style={{ height }}
      >
        Map unavailable — the restaurant has no location set
      </div>
    );
  }

  const points = me ? [store, me] : [store];
  const distanceText = distanceKm == null
    ? null
    : `${distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm)} km`;

  return (
    <div className="relative rounded-2xl overflow-hidden" style={{ height }}>
      {/* Leaflet needs an explicit height on its own element */}
      <MapContainer
        center={[store.lat, store.lng]}
        zoom={15}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom={false}
        attributionControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <Marker position={[store.lat, store.lng]} icon={markers.store}>
          <Popup>
            <span className="font-semibold">{restaurantName}</span>
            {store.address && <><br /><span className="text-xs">{store.address}</span></>}
          </Popup>
        </Marker>

        {me && (
          <Marker position={[me.lat, me.lng]} icon={markers.me}>
            <Popup><span className="text-sm">{customerLabel}</span></Popup>
          </Marker>
        )}

        {route && (
          <>
            <Polyline positions={route} color="#ffffff" weight={8} opacity={0.85} />
            <Polyline positions={route} color={brandColor} weight={4} opacity={1} />
          </>
        )}

        <FitBounds points={points} />
      </MapContainer>

      {/* Distance / ETA chips — the same figures the route was drawn from */}
      {(distanceText || durationMin) && (
        <div className="absolute left-2 top-2 z-[1000] flex gap-1.5">
          {distanceText && (
            <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold shadow-sm">
              {distanceText}
            </span>
          )}
          {durationMin && (
            <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold shadow-sm">
              {durationMin} min drive
            </span>
          )}
        </div>
      )}

      {loading && me && (
        <span className="absolute right-2 top-2 z-[1000] rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium shadow-sm text-slate-600">
          Finding route…
        </span>
      )}
    </div>
  );
}