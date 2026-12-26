import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, ChevronRight } from 'lucide-react';

const cardStyle = {
  background: 'var(--of-color-card)',
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 18,
};

// "Loyalty" — compact. Just the current points balance and a tap-through to the
// full card/rewards page. Balance comes from getCustomerLoyaltyView.
export default function ProfileLoyaltySection({ points = 0, tier, vendorId, loading }) {
  const navigate = useNavigate();
  const hasVendor = Boolean(vendorId);

  return (
    <button
      type="button"
      onClick={() => hasVendor && navigate(`/CustomerLoyalty?vendor=${vendorId || ''}`)}
      disabled={!hasVendor}
      className="w-full p-4 flex items-center gap-3 text-left disabled:opacity-70"
      style={cardStyle}
    >
      <span
        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
        style={{ background: 'color-mix(in srgb, var(--of-color-primary) 12%, transparent)', color: 'var(--of-color-primary)' }}
      >
        <Star className="w-4 h-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold" style={{ color: 'var(--of-color-text-muted)' }}>Loyalty points</p>
        <p className="text-lg font-extrabold leading-tight" style={{ color: 'var(--of-color-text)' }}>
          {loading ? '—' : Number(points || 0).toLocaleString()}
          {tier ? <span className="text-[11px] font-bold ml-2" style={{ color: 'var(--of-color-primary)' }}>{tier}</span> : null}
        </p>
      </div>
      {hasVendor && <ChevronRight className="w-5 h-5 shrink-0" style={{ color: 'var(--of-color-text-muted)' }} />}
    </button>
  );
}