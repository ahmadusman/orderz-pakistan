import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Star, Gift, ArrowRight } from 'lucide-react';

const cardStyle = {
  background: 'var(--of-color-card)',
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 18,
};

// "Loyalty" — read-only here. The balance comes from getCustomerLoyaltyView,
// which returns the customer's own wallet (keyed by customer_user_id); the card
// and rewards stay on the existing loyalty page.
export default function ProfileLoyaltySection({ points = 0, lifetimePoints = 0, tier, vendorId, loading }) {
  const navigate = useNavigate();
  const hasVendor = Boolean(vendorId);

  return (
    <section className="p-4 sm:p-5" style={cardStyle}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold" style={{ color: 'var(--of-color-text)' }}>Loyalty</h2>
        {tier && <span className="text-[11px] font-bold" style={{ color: 'var(--of-color-primary)' }}>{tier}</span>}
      </div>

      <div className="mt-3 flex items-end gap-4">
        <div>
          <p className="text-2xl font-extrabold leading-none" style={{ color: 'var(--of-color-text)' }}>
            {loading ? '—' : Number(points || 0).toLocaleString()}
            <span className="text-xs font-bold ml-1" style={{ color: 'var(--of-color-text-muted)' }}>pts</span>
          </p>
          <p className="text-[11px] mt-1" style={{ color: 'var(--of-color-text-muted)' }}>Current balance</p>
        </div>
        {!loading && Number(lifetimePoints) > 0 && (
          <div>
            <p className="text-sm font-bold leading-none" style={{ color: 'var(--of-color-text)' }}>
              {Number(lifetimePoints).toLocaleString()}
            </p>
            <p className="text-[11px] mt-1" style={{ color: 'var(--of-color-text-muted)' }}>Lifetime</p>
          </div>
        )}
      </div>

      <Button
        onClick={() => navigate(`/CustomerLoyalty?vendor=${vendorId || ''}`)}
        disabled={!hasVendor}
        className="mt-4 w-full"
        style={{ background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)' }}
      >
        <Gift className="w-4 h-4 mr-2" />
        View card / Rewards
        <ArrowRight className="w-4 h-4 ml-2" />
      </Button>

      <p className="text-[11px] mt-2 flex items-center gap-1" style={{ color: 'var(--of-color-text-muted)' }}>
        <Star className="w-3 h-3" />
        Points are added automatically on your orders and can only be spent on the loyalty card.
      </p>
    </section>
  );
}