import React from 'react';
import { Clock, MapPin, ShieldCheck } from 'lucide-react';
import CustomerWelcomeLine from '@/components/menu/CustomerWelcomeLine';

// Readable text colour for a hex background (white on dark brands).
function readableFg(hex) {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return '#FFFFFF';
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#000000' : '#FFFFFF';
}

// Showcase web layout: the thin promo bar + the full-width hero (logo, store
// name, tagline, open status, address) and the optional payment badge row.
export default function ShowcaseHero({ profile, design, isStoreOpen, hoursText, user }) {
  const d = design || {};
  const primary = d.primary_color || '#111827';
  const promoFg = readableFg(primary);
  const heroImg = d.showcase_hero_image || d.web_header_bg_image || profile?.vendor_header_bg_image || '';
  const tagline = d.showcase_tagline || '';
  const address = profile?.vendor_location?.address || '';
  // AI video header (Design Studio → Header → Video). Same test and <video>
  // attributes as WebMenuHeader, so turning it on in either surface behaves
  // identically; the still falls back to the showcase image, then the header
  // image, then the brand gradient.
  const videoOn = !!(d.header_video_enabled && d.header_video_url);
  const videoOverlay = d.header_video_overlay ?? 20;

  return (
    <>
      {d.showcase_promo_text ? (
        <div
          className="text-center text-xs sm:text-sm font-medium tracking-wide px-4 py-2"
          style={{ backgroundColor: primary, color: promoFg }}
        >
          {d.showcase_promo_text}
        </div>
      ) : null}

      <header
        className="relative overflow-hidden"
        style={videoOn ? { minHeight: `${d.header_video_height || 220}px` } : undefined}
      >
        {videoOn ? (
          <video src={d.header_video_url} autoPlay loop muted={d.header_video_muted !== false} playsInline className="w-full h-full object-cover absolute inset-0" />
        ) : heroImg ? (
          <img src={heroImg} alt="" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(120deg, ${primary}, ${d.accent_color || primary})` }}
          />
        )}
        {videoOn ? (
          <>
            <div
              className="absolute inset-0"
              style={{ background: `linear-gradient(to bottom, rgba(0,0,0,${videoOverlay / 100}), transparent)` }}
            />
            <div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.24), rgba(0,0,0,0.6))' }}
            />
          </>
        ) : (
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.28), rgba(0,0,0,0.68))' }}
          />
        )}

        <div className="relative max-w-6xl mx-auto px-6 py-16 sm:py-20 text-white">
          <div className="flex flex-col items-center text-center gap-4">
            {profile?.vendor_logo_url ? (
              <img
                src={profile.vendor_logo_url}
                alt={profile?.vendor_store_name || 'Store logo'}
                className="w-20 h-20 rounded-2xl object-cover bg-white/10 ring-1 ring-white/30"
              />
            ) : null}
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
              {profile?.vendor_store_name || 'Our Menu'}
            </h1>
            <CustomerWelcomeLine
              user={user}
              vendorId={profile?.vendor_id}
              style={{ color: '#FFFFFF', opacity: 0.95 }}
            />
            {tagline ? <p className="text-sm sm:text-lg text-white/85 max-w-2xl">{tagline}</p> : null}

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs sm:text-sm text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: isStoreOpen ? '#22C55E' : '#EF4444' }}
                />
                {isStoreOpen ? 'Open now' : 'Closed'}
              </span>
              {hoursText ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  {hoursText}
                </span>
              ) : null}
              {address ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  {address}
                </span>
              ) : null}
            </div>

            {d.showcase_show_payment_badges ? (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 text-gray-800 text-xs font-medium px-3 py-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Secure checkout
                </span>
                {['Visa', 'Mastercard', 'Amex', 'PayPal', 'Cash'].map((label) => (
                  <span
                    key={label}
                    className="rounded-full border border-white/40 text-white/90 text-xs font-medium px-3 py-1.5"
                  >
                    {label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </header>
    </>
  );
}