import React, { useEffect, useState } from 'react';
import { MapPin, Phone, Clock, Navigation, Copy, Check, ExternalLink } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import RestaurantRouteMap from '@/components/map/RestaurantRouteMap';
import { getOpeningHours } from '@/lib/openingHours';
import { toast } from '@/lib/dialogs';
import CustomerLocationPicker from './CustomerLocationPicker';

// Classic Design 1 — "directions to the restaurant" pop-up, opened from the
// address chip in the brand header (never shown inline on the home screen).
//
// The map itself is the shared RestaurantRouteMap, the same component the
// Drill-In home renders, so both surfaces look and behave identically.
//
// The customer pin comes from the SAME useCustomerLocation store the header's
// "Deliver to" line reads (passed in as `location`), so the pin and the header
// text always describe one address. It is never faked when none is known.

const roundBtn = {
  display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 999,
  padding: '8px 14px', fontSize: 12.5, fontWeight: 700, border: 'none',
};

export default function ClassicDesign1DirectionsDialog({
  open, onOpenChange, profile, location, brandColor = '#2E6BE6',
}) {
  const storeName = profile?.vendor_store_name || 'Restaurant';
  const vendorLoc = profile?.vendor_location || null;
  const hasCoords = !!(vendorLoc && typeof vendorLoc.lat === 'number' && typeof vendorLoc.lng === 'number');
  const storeAddress = vendorLoc?.address || '';
  const phone = profile?.vendor_phone || profile?.vendor_whatsapp || '';
  const hours = getOpeningHours(profile?.vendor_operating_hours, profile?.vendor_timezone);

  // Customer position — the very state the header's "Deliver to" line shows.
  const coords = location?.coords || null;
  const ensureCoords = location?.ensureCoords;
  const [copied, setCopied] = useState(false);

  // An address the customer typed (checkout / header) starts without
  // coordinates; resolve them so the pin lands on the address on screen.
  useEffect(() => {
    if (!open || !ensureCoords) return;
    ensureCoords();
  }, [open, ensureCoords]);

  const copyAddress = async () => {
    if (!storeAddress) return;
    try {
      await navigator.clipboard.writeText(storeAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy the address.");
    }
  };

  const openInMaps = () => {
    const destination = hasCoords
      ? `${vendorLoc.lat},${vendorLoc.lng}`
      : encodeURIComponent(storeAddress);
    if (!destination) return;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const url = isIOS
      ? `https://maps.apple.com/?daddr=${destination}`
      : `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
    window.open(url, '_blank', 'noopener');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 gap-0 overflow-y-auto rounded-2xl max-h-[92dvh]">
        <div className="flex items-center gap-2 px-4 pt-4 pb-3">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full shrink-0"
            style={{ background: `${brandColor}1a`, color: brandColor }}
          >
            <Navigation size={16} />
          </span>
          <div className="min-w-0 pr-8">
            <p className="truncate text-[15px] font-bold leading-tight">{storeName}</p>
            <p className="text-[11px] text-slate-500">Directions &amp; restaurant info</p>
          </div>
        </div>

        <div className="px-4">
          <RestaurantRouteMap
            restaurantLocation={vendorLoc}
            customerLocation={coords}
            restaurantName={storeName}
            customerLabel="You are here"
            brandColor={brandColor}
            height={210}
          />
        </div>

        {/* The route needs a real customer position — the same one the header
            shows. Nothing is faked: without it the restaurant info still works. */}
        <div className="px-4 pt-3">
          {!coords && (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[12.5px] leading-snug text-slate-600">
                {location?.address
                  ? 'Placing your address on the map… you can also set it again below.'
                  : 'Set your delivery location to draw the route from where you are.'}
              </p>
              <div className="mt-2">
                <CustomerLocationPicker location={location} brandColor={brandColor} />
              </div>
            </div>
          )}
        </div>

        {/* Restaurant info card */}
        <div className="px-4 pb-4 pt-3">
          <div className="rounded-xl border border-slate-200 p-3">
            {storeAddress && (
              <button
                type="button"
                onClick={copyAddress}
                className="flex w-full items-start gap-2 text-left"
              >
                <MapPin size={15} className="mt-0.5 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 text-[13px] leading-snug text-slate-700">{storeAddress}</span>
                {copied
                  ? <Check size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                  : <Copy size={14} className="mt-0.5 shrink-0 text-slate-400" />}
              </button>
            )}

            <div className="mt-2.5 flex items-start gap-2">
              <Clock size={15} className="mt-0.5 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                {hours.hasHours ? (
                  <>
                    <p className="flex flex-wrap items-baseline gap-1.5 text-[13px] leading-snug text-slate-700">
                      <span className="font-semibold">Today</span>
                      <span>{hours.todayText}</span>
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                        style={hours.openNow
                          ? { background: '#dcfce7', color: '#15803d' }
                          : { background: '#fee2e2', color: '#b91c1c' }}
                      >
                        {hours.openNow ? 'Open now' : 'Closed'}
                      </span>
                    </p>
                    <div className="mt-1 space-y-0.5">
                      {hours.days.map((day) => (
                        <p
                          key={day.key}
                          className="flex justify-between gap-3 text-[11.5px] leading-tight"
                          style={{
                            color: day.isToday ? '#0f172a' : '#94a3b8',
                            fontWeight: day.isToday ? 700 : 400,
                          }}
                        >
                          <span>{day.isToday ? `${day.label} · today` : day.label}</span>
                          <span>{day.text}</span>
                        </p>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-[12.5px] text-slate-500">Opening hours not listed — call to confirm.</p>
                )}
              </div>
            </div>

            {phone && (
              <a
                href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                className="mt-2.5 flex items-center gap-2 text-[13px] text-slate-700"
              >
                <Phone size={15} className="shrink-0 text-slate-400" />
                <span className="underline decoration-slate-300 underline-offset-2">{phone}</span>
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={openInMaps}
            disabled={!hasCoords && !storeAddress}
            style={{
              ...roundBtn,
              marginTop: 12,
              width: '100%',
              justifyContent: 'center',
              height: 44,
              background: brandColor,
              color: '#fff',
              opacity: !hasCoords && !storeAddress ? 0.5 : 1,
            }}
          >
            <ExternalLink size={15} /> Open in Maps
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}