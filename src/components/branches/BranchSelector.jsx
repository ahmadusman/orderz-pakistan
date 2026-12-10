import React, { useEffect, useState } from 'react';
import { MapPin, ChevronRight, Navigation } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import {
  BRANCH_BYPASS_PARAM, resolveBranchUrl, withBranchBypass, parseBranchTarget, distanceKm,
} from '@/lib/branchLinks';
import { storedCustomerCoords } from '@/hooks/useCustomerLocation';

const formatKm = (km) => (km < 1 ? `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m` : `${km.toFixed(1)} km`);

// Branch-selection landing page for vendors that link sibling locations.
//
// Shown INSTEAD of the menu on a fresh visit (WebMenu gates on it before any
// layout dispatches). Purely navigational: picking a sibling leaves for that
// store's own menu, picking this location reveals the menu already loaded
// behind it. No data, cart or loyalty crosses between branches.
//
// Brand-themed from the vendor's own design_config, mobile-first: one column of
// full-width tap targets.
export default function BranchSelector({ profile, design, links = [], onPickThis, menuPath = '/WebMenu' }) {
  const brand = design.primary_color || '#111827';
  const name = profile.vendor_store_name || 'Choose a location';
  const thisLabel = (design.branch_label || '').trim() || name;
  const address = profile.vendor_location?.address || '';
  const logo = profile.vendor_logo_url;

  // ── Distance from the customer ─────────────────────────────────────────
  // Where the customer is: a location already set on this device, else the
  // device's own position (asked once, never saved). Nothing is written back,
  // so simply looking at the branch list cannot overwrite the address the
  // customer typed at checkout.
  const [customerCoords, setCustomerCoords] = useState(storedCustomerCoords);
  useEffect(() => {
    if (customerCoords) return undefined;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return undefined;
    let live = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => { if (live) setCustomerCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
      () => { /* no permission — the cards simply show no distance */ },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5 * 60 * 1000 },
    );
    return () => { live = false; };
  }, [customerCoords]);

  // A sibling link carries only a name, so each sibling store's own public
  // profile is read for the coordinates of its address.
  const [siblingCoords, setSiblingCoords] = useState({});
  const linksKey = links.map((link) => link.url).join('|');
  useEffect(() => {
    let live = true;
    (async () => {
      const found = {};
      await Promise.all(links.map(async (link, i) => {
        const { slug, vendorId } = parseBranchTarget(resolveBranchUrl(link.url, menuPath));
        if (!slug && !vendorId) return;
        try {
          const rows = await base44.entities.PublicVendorProfile.filter(
            slug ? { vendor_slug: slug } : { vendor_id: vendorId },
          );
          const location = (rows || [])[0]?.vendor_location;
          if (typeof location?.lat === 'number' && typeof location?.lng === 'number') {
            found[i] = { lat: location.lat, lng: location.lng };
          }
        } catch {
          /* unknown location — this sibling shows no distance */
        }
      }));
      if (live) setSiblingCoords(found);
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linksKey, menuPath]);

  const thisCoords = typeof profile.vendor_location?.lat === 'number'
    && typeof profile.vendor_location?.lng === 'number'
    ? { lat: profile.vendor_location.lat, lng: profile.vendor_location.lng }
    : null;

  const places = [
    { key: 'this', isThis: true, label: thisLabel, address, coords: thisCoords },
    ...links.map((link, i) => ({
      key: `sibling-${i}`,
      isThis: false,
      label: link.label || 'Other location',
      coords: siblingCoords[i] || null,
      target: withBranchBypass(resolveBranchUrl(link.url, menuPath)),
    })),
  ].map((place) => ({
    ...place,
    km: customerCoords && place.coords ? distanceKm(customerCoords, place.coords) : null,
  }));

  // Nearest first, once distances are known; a location whose distance is
  // unknown keeps its position after them, so no branch ever disappears.
  const ordered = places.some((place) => typeof place.km === 'number')
    ? [...places].sort((a, b) => (typeof a.km === 'number' ? a.km : Infinity)
      - (typeof b.km === 'number' ? b.km : Infinity))
    : places;
  const nearestKey = ordered.find((place) => typeof place.km === 'number')?.key;

  // Branch → branch navigation stays INSIDE this window: a sibling is loaded as
  // a real navigation of this app's own menu URL (same origin, same tab), so an
  // installed app never hands the customer to the system browser and only a
  // genuinely different site is opened normally.
  const openBranch = (rawTarget) => {
    let parsed;
    try {
      parsed = new URL(rawTarget, window.location.origin);
    } catch {
      return;
    }
    // Which store does this link point at (every hand-typed link shape)?
    const { slug, vendorId } = parseBranchTarget(rawTarget);

    // A sibling is another store in THIS app, so it opens inside the app: same
    // window, on the surface already in use. It is loaded as a real navigation
    // of this app's own menu URL (not a client-side route change) so the new
    // store always resolves from scratch and renders its menu; the origin
    // never changes, so an installed app stays in the app.
    if (slug || vendorId) {
      const query = new URLSearchParams();
      if (slug) query.set('slug', slug);
      else query.set('vendor', vendorId);
      query.set(BRANCH_BYPASS_PARAM, '1');
      window.location.assign(`${menuPath}?${query.toString()}`);
      return;
    }
    if (parsed.origin === window.location.origin) {
      window.location.assign(parsed.toString());
      return;
    }
    // A genuinely different site (the branch's own website) — same tab.
    window.location.assign(parsed.toString());
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center px-4 py-10 sm:py-14"
      style={{
        background: `linear-gradient(180deg, ${brand}14 0%, #ffffff 45%)`,
        fontFamily: design.font_family || undefined,
      }}
    >
      <div className="w-full max-w-md">
        {/* Brand lockup */}
        <div className="flex flex-col items-center text-center">
          {logo ? (
            <img
              src={logo}
              alt={name}
              className="w-16 h-16 rounded-2xl object-cover shadow-sm bg-white"
              style={{ width: design.logo_size ? Math.min(design.logo_size, 96) : 64, height: design.logo_size ? Math.min(design.logo_size, 96) : 64 }}
            />
          ) : (
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-bold text-white shadow-sm"
              style={{ background: brand }}
            >
              {name.charAt(0)}
            </div>
          )}
          <h1 className="mt-4 text-xl sm:text-2xl font-bold text-gray-900 leading-tight">{name}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {links.length > 1 ? 'Which location are you ordering from?' : 'Choose a location to start your order'}
          </p>
        </div>

        {/* Location cards — nearest first, each with its distance */}
        <div className="mt-6 space-y-3">
          {ordered.map((place) => (
            <button
              key={place.key}
              type="button"
              onClick={place.isThis ? onPickThis : () => openBranch(place.target)}
              className={place.isThis
                ? 'w-full text-left rounded-2xl bg-white border-2 p-4 flex items-center gap-3 shadow-sm transition hover:shadow-md active:scale-[0.99]'
                : 'w-full text-left rounded-2xl bg-white border border-gray-200 p-4 flex items-center gap-3 shadow-sm transition hover:border-gray-300 hover:shadow-md active:scale-[0.99]'}
              style={place.isThis ? { borderColor: brand } : undefined}
            >
              <span
                className={place.isThis
                  ? 'w-10 h-10 rounded-full flex items-center justify-center shrink-0'
                  : 'w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center shrink-0 text-gray-500'}
                style={place.isThis ? { background: `${brand}1a`, color: brand } : undefined}
              >
                {place.isThis ? <Navigation className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-gray-900 truncate">{place.label}</span>
                  {place.key === nearestKey && (
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                      style={{ background: `${brand}1a`, color: brand }}
                    >
                      Nearest
                    </span>
                  )}
                </span>
                {place.address && (
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{place.address}</span>
                  </span>
                )}
                <span
                  className="mt-0.5 block text-xs"
                  style={typeof place.km === 'number' ? { color: brand, fontWeight: 600 } : undefined}
                >
                  {typeof place.km === 'number' ? `${formatKm(place.km)} away` : 'Open this location’s menu'}
                </span>
              </span>
              <ChevronRight
                className={place.isThis ? 'w-5 h-5 shrink-0' : 'w-5 h-5 text-gray-400 shrink-0'}
                style={place.isThis ? { color: brand } : undefined}
              />
            </button>
          ))}
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          Each location has its own menu, prices and offers.
        </p>
      </div>
    </div>
  );
}