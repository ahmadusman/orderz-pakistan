import React, { useEffect, useRef, useState } from 'react';
import { Star, Award } from 'lucide-react';
import { loadJsBarcode } from '@/lib/jsBarcode';

// The customer's digital loyalty card: vendor branding, name, points and a
// scannable Code128 barcode of member_code. member_code — never the phone
// number — is what the barcode carries, so no PII is on the code.
// `tier` (optional) shows as a small chip; `achievements` (optional array of
// { id, name, Icon }) shows as small earned-badge chips — both ON the card, so
// the page needs no separate achievements/tier sections.
export default function LoyaltyCard({ vendor, customer, tier = null, achievements = [] }) {
  const svgRef = useRef(null);
  const [barcodeFailed, setBarcodeFailed] = useState(false);
  const memberCode = customer?.member_code ? String(customer.member_code) : '';

  // Render the barcode once JsBarcode is on the page.
  useEffect(() => {
    if (!memberCode || !svgRef.current) return;
    let cancelled = false;
    loadJsBarcode()
      .then((JsBarcode) => {
        if (cancelled || !svgRef.current) return;
        JsBarcode(svgRef.current, memberCode, {
          format: 'CODE128',
          width: 4,
          height: 120,
          displayValue: false,
          margin: 0,
          background: '#ffffff',
          lineColor: '#000000',
        });
      })
      .catch(() => {
        if (!cancelled) setBarcodeFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [memberCode]);

  // Keep the screen from dimming while the card is open for scanning. Browsers
  // expose no brightness control, so the wake lock is the real brightness help.
  useEffect(() => {
    let sentinel = null;
    let released = false;
    if (navigator.wakeLock?.request) {
      navigator.wakeLock
        .request('screen')
        .then((s) => {
          if (released) s.release().catch(() => {});
          else sentinel = s;
        })
        .catch(() => {});
    }
    return () => {
      released = true;
      if (sentinel) sentinel.release().catch(() => {});
    };
  }, []);

  if (!memberCode) return null;

  const prettyCode = memberCode.replace(/(\d{4})(?=\d)/g, '$1 ');

  return (
    <div className="rounded-2xl bg-gradient-to-br from-purple-700 via-purple-600 to-pink-600 p-5 text-white shadow-lg">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          {vendor?.vendor_logo_url ? (
            <img
              src={vendor.vendor_logo_url}
              alt={vendor.vendor_store_name || 'Restaurant'}
              className="w-11 h-11 rounded-full bg-white object-contain p-1 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Star className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="font-bold text-lg leading-tight truncate">
              {customer.customer_name || 'Loyalty Member'}
            </p>
            <p className="text-xs text-purple-100 truncate">
              {vendor?.vendor_store_name || 'Loyalty Card'}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="text-2xl font-bold leading-none">{customer.total_points?.toLocaleString() || 0}</p>
          <p className="text-[11px] text-purple-100 mt-1">points</p>
        </div>
      </div>

      {/* Small tier chip + earned achievement badges, right on the card */}
      {(tier || achievements.length > 0) && (
        <div className="flex items-center gap-1.5 flex-wrap mb-4">
          {tier && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-1 text-[11px] font-bold">
              <Award className="w-3 h-3" /> {tier}
            </span>
          )}
          {achievements.map((a) => {
            const Icon = a.Icon;
            return (
              <span
                key={a.id}
                title={a.name}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-[10px] font-medium"
              >
                {Icon ? <Icon className="w-3 h-3" /> : null} {a.name}
              </span>
            );
          })}
        </div>
      )}

      <div className="rounded-xl bg-white p-3">
        {barcodeFailed ? (
          <p className="text-center font-mono text-xl font-bold tracking-widest text-gray-900 py-6">
            {prettyCode}
          </p>
        ) : (
          <svg
            ref={svgRef}
            role="img"
            aria-label={`Loyalty member barcode ${memberCode}`}
            className="mx-auto block h-auto max-w-full"
            preserveAspectRatio="xMidYMid meet"
          />
        )}
        <p className="text-center font-mono text-sm tracking-[0.2em] text-gray-900 mt-1">
          {prettyCode}
        </p>
      </div>

      <p className="text-[11px] text-center text-purple-100 mt-3">
        Show this card at the counter to earn or redeem points
      </p>
    </div>
  );
}