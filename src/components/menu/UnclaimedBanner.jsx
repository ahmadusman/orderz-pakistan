import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { UNCLAIMED_ORDERING_MESSAGE } from '@/lib/claimStatus';

// Amber warning strip for an unclaimed (not yet owned) restaurant listing.
// Ordering is disabled there, so the banner is pinned to the top of every menu
// and cart surface: it stays visible while the customer scrolls and browses.
export default function UnclaimedBanner({ message = UNCLAIMED_ORDERING_MESSAGE, className = '' }) {
  return (
    <div
      role="alert"
      className={`sticky top-0 z-[100] flex items-start gap-2 px-4 py-3 ${className}`}
      style={{
        background: '#FCD34D',
        color: '#3F2A06',
        borderBottom: '1px solid #F59E0B',
        boxShadow: '0 2px 8px rgba(16,24,40,0.12)',
      }}
    >
      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: '#92400E' }} />
      <p className="text-sm font-semibold leading-snug">{message}</p>
    </div>
  );
}