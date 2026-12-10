import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Star, LogIn, ChevronRight } from 'lucide-react';
import { base44 } from '@/api/base44Client';

// Customer sign-in link + rewards points block for the Drill-In Home screen.
// Reads the SAME data as the standalone loyalty page (getCustomerLoyaltyView,
// service role) so no loyalty entity is opened to public reads, and hides
// itself when the vendor has no active loyalty program — including in the
// Design Studio preview, so the studio shows the block exactly when customers
// would. In preview the auth side is static: signed-out presentation, no auth
// call, no login redirect.
export default function DrillInRewardsBlock({ vendorId, previewMode = false }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (previewMode) return undefined;
    let cancelled = false;
    base44.auth.isAuthenticated()
      .then(async (ok) => {
        if (ok && !cancelled) setUser(await base44.auth.me());
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [previewMode]);

  const phone = user?.customer_phone || user?.customer_whatsapp || '';

  const { data: view } = useQuery({
    queryKey: ['drillin-loyalty', vendorId, phone],
    // Unwrap the invoke envelope: every other invoke site reads res.data, but
    // this block used to read the envelope itself, so `view.program` was
    // always undefined and the block NEVER rendered on the live menu —
    // signed in or out — even when the vendor had an active program.
    queryFn: async () => {
      const res = await base44.functions.invoke('getCustomerLoyaltyView', {
        vendor_id: vendorId,
        customer_phone: phone || undefined,
      });
      return res.data;
    },
    enabled: !!vendorId,
    staleTime: 30 * 1000,
  });

  const program = view?.program;
  const customer = view?.customer;
  // Hidden when the vendor has no active loyalty program. Runs in preview too
  // (preview fetches the real program for the draft's vendor), so the Design
  // Studio shows the block exactly when the live menu would.
  if (!vendorId || !program) return null;

  const points = customer?.total_points || 0;
  const tier = customer?.current_tier || program?.tiers?.[0]?.name || null;
  const nextReward = (view?.rewards || []).find(r => (r.points_required || 0) > points);

  const handleSignIn = () => {
    if (previewMode) return;
    const next = `${window.location.pathname}${window.location.search}`;
    base44.auth.redirectToLogin(next);
  };
  const handleSignOut = () => {
    if (previewMode) return;
    base44.auth.logout(`${window.location.pathname}${window.location.search}`);
  };

  return (
    <div
      className="mt-4 p-4 flex items-center gap-3"
      style={{ background: 'var(--of-color-card)', borderRadius: 'var(--of-radius-card)', boxShadow: 'var(--of-shadow-card)' }}
    >
      <div
        className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
        style={{ background: 'var(--of-color-primary)' }}
      >
        <Star className="w-5 h-5" style={{ color: 'var(--of-color-on-primary)' }} />
      </div>

      <div className="flex-1 min-w-0">
        {user ? (
          <>
            <p className="font-bold leading-tight" style={{ color: 'var(--of-color-text)' }}>
              {points} points{program?.tier_system_enabled && tier ? ` · ${tier}` : ''}
            </p>
            <p className="text-xs truncate" style={{ color: 'var(--of-color-text-muted)' }}>
              {nextReward
                ? `${nextReward.points_required - points} more points → ${nextReward.title || nextReward.name || 'next reward'}`
                : phone
                  ? 'Earn points on every order'
                  : 'Add your phone at checkout to start earning points'}
            </p>
          </>
        ) : (
          <>
            <p className="font-bold leading-tight" style={{ color: 'var(--of-color-text)' }}>Rewards &amp; points</p>
            <p className="text-xs truncate" style={{ color: 'var(--of-color-text-muted)' }}>
              Sign in to collect points on every order
            </p>
          </>
        )}
      </div>

      {user ? (
        <div className="flex flex-col items-end gap-1 shrink-0">
          <Link
            to={`/CustomerLoyalty?vendor=${vendorId}&phone=${encodeURIComponent(phone)}`}
            className="flex items-center gap-0.5 text-sm font-semibold"
            style={{ color: 'var(--of-color-primary)' }}
          >
            View rewards <ChevronRight className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="text-xs"
            style={{ color: 'var(--of-color-text-muted)' }}
          >
            Sign out
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleSignIn}
          className="flex items-center gap-1.5 rounded-full font-semibold shrink-0 active:scale-[0.98] transition"
          style={{ background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)', padding: '10px 18px' }}
        >
          <LogIn className="w-4 h-4" /> Sign in
        </button>
      )}
    </div>
  );
}