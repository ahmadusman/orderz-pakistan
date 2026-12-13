import React from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl, formatPackageName } from '@/utils';
import { normalizePackage } from '@/lib/packageTier';
import { getPlanByTier } from '@/lib/vendorNav';
import usePlans from '@/hooks/usePlans';
import { Crown, Calendar, CreditCard, Settings, ArrowRight, CheckCircle2 } from 'lucide-react';

export default function SubscriptionStatusCard({ user }) {
  const navigate = useNavigate();
  // Plan name from the live package config (admin Packages & Pricing).
  const { catalog } = usePlans();
  if (!user) return null;

  const pkg = normalizePackage(user.subscription_package);
  const isUnclaimed = !!user._is_unclaimed_listing;
  const effectivePackage = isUnclaimed ? 'standard' : pkg;
  const planName = getPlanByTier(effectivePackage, catalog)?.name || formatPackageName(effectivePackage);

  const trialActive = !!user.is_trial_active;

  // Billing date: trial end date, or existing subscription expiry
  let billingDateLabel = '—';
  let billingDateDetail = '';
  if (trialActive && user.trial_end_date) {
    billingDateLabel = new Date(user.trial_end_date).toLocaleDateString(undefined, {
      year: 'numeric', month: 'short', day: 'numeric'
    });
    billingDateDetail = 'Trial ends · first charge';
  } else if (user.subscription_expires) {
    billingDateLabel = new Date(user.subscription_expires).toLocaleDateString(undefined, {
      year: 'numeric', month: 'short', day: 'numeric'
    });
    billingDateDetail = user.is_yearly_subscriber ? 'Yearly renewal' : 'Monthly renewal';
  } else if (user.stripe_subscription_id) {
    billingDateDetail = 'Active subscription';
  }

  const statusLabel = trialActive ? 'Free Trial' : user.stripe_subscription_id ? 'Active' : 'Free Plan';

  return (
    <div className="vd-card overflow-hidden">
      {/* Header band */}
      <div className="p-5 flex items-center gap-3 bg-vd-accentSoft">
        <div className="w-11 h-11 rounded-vd-control bg-vd-accent flex items-center justify-center shrink-0">
          <Crown className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-vd-meta text-xs font-medium uppercase tracking-wide">Current Plan</p>
          <p className="text-vd-accentText font-bold text-lg leading-tight truncate">
            {planName.toUpperCase()}
          </p>
        </div>
        <span className="text-xs font-semibold text-vd-accentText bg-vd-card px-3 py-1 rounded-vd-pill shrink-0">
          {statusLabel}
        </span>
      </div>

      {/* Details */}
      <div className="p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-vd-control bg-vd-muted flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4 text-vd-meta" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-vd-meta">Next billing date</p>
            <p className="text-sm font-semibold text-vd-text truncate">{billingDateLabel}</p>
            {billingDateDetail && (
              <p className="text-xs text-vd-meta">{billingDateDetail}</p>
            )}
          </div>
        </div>

        {trialActive && user.trial_end_date && (
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-vd-control bg-vd-warnChip flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-vd-warnChipText" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-vd-meta">Trial status</p>
              <p className="text-sm font-semibold text-vd-text">
                No payment required until trial ends
              </p>
            </div>
          </div>
        )}

        {user.is_yearly_subscriber && (
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-vd-control bg-vd-muted flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4 text-vd-meta" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-vd-meta">Billing cycle</p>
              <p className="text-sm font-semibold text-vd-text">Yearly subscription</p>
            </div>
          </div>
        )}

        <button
          onClick={() => navigate(createPageUrl('VendorPayment'))}
          className="w-full flex items-center justify-between gap-2 mt-2 px-4 py-3 rounded-vd-control text-white font-semibold text-sm transition hover:opacity-90 bg-vd-accent"
        >
          <span className="flex items-center gap-2">
            <Settings className="w-4 h-4" />
            Manage subscription
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}