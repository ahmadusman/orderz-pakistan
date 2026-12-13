import React, { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { capClaimedPackage } from '@/lib/packageTier';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { NAV_ITEMS_BY_ID, isItemLocked, planLabel, priceDeltaFrom, getPlanByTier, minPlanFor } from '@/lib/vendorNav';
import { formatPKR } from '@/lib/plans';
import usePlans from '@/hooks/usePlans';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Check, Lock } from 'lucide-react';

// A real page (not a blocking modal) shown when a vendor opens a module their
// plan doesn't include. Honest about what upgrading gets them; the price gap is
// computed from the shared PLANS object so it can never drift from the pricing
// page.
export default function FeaturePreview() {
  const { moduleId } = useParams();
  const navigate = useNavigate();

  const { effectiveUser: user, isLoading } = useEffectiveVendor();

  // Plan names and the price gap come from the live package config.
  const { catalog } = usePlans();

  const item = NAV_ITEMS_BY_ID[moduleId];

  const isUnclaimed = !!user?._is_unclaimed_listing;
  const effectiveTier = user ? (isUnclaimed ? 'standard' : capClaimedPackage(user.subscription_package, user.is_claimed_listing)) : 'starter';
  const locked = item ? isItemLocked(item, effectiveTier) : false;

  // If the module doesn't exist or the vendor already has it, don’t pretend —
  // send them to the real screen.
  useEffect(() => {
    if (isLoading || !user) return;
    if (!item) return;
    if (!locked) navigate(createPageUrl(item.path), { replace: true });
  }, [isLoading, user, item, locked, navigate]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Module not found</h1>
        <p className="text-gray-500 mt-2">This module doesn’t exist yet.</p>
        <Button className="mt-6" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to dashboard
        </Button>
      </div>
    );
  }

  const Icon = item.icon;
  const requiredTier = minPlanFor(item);
  const targetPlan = getPlanByTier(requiredTier, catalog);
  const delta = priceDeltaFrom(effectiveTier, requiredTier, catalog);

  return (
    <div className="min-h-screen bg-[#F1F5F9]">
      <div className="flex items-center gap-3 px-6 py-4 bg-white border-b border-gray-100 shadow-sm sticky top-0 z-30">
        <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Back
        </Button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{item.label}</h1>
          <p className="text-sm text-gray-500">Feature preview</p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-10">
        {/* Hero illustration — a tasteful placeholder. Swap for a real
            screenshot / loop of the feature once assets are available. */}
        <div className="rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 border border-gray-200 aspect-[16/9] flex items-center justify-center mb-8">
          <div className="flex flex-col items-center gap-3 text-gray-400">
            <div className="w-20 h-20 rounded-2xl bg-white shadow-sm flex items-center justify-center">
              <Icon className="w-10 h-10 text-gray-500" />
            </div>
            <p className="text-xs font-medium uppercase tracking-wider">Preview of {item.label}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-2">
          <Lock className="w-4 h-4 text-gray-400" />
          <span className="text-sm text-gray-500">Included in {planLabel(requiredTier, catalog)}</span>
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">{item.label}</h2>
        <p className="text-gray-600 mb-6">{item.description}</p>

        <ul className="space-y-3 mb-8">
          {(item.benefits || []).map((b) => (
            <li key={b} className="flex items-start gap-3">
              <span className="mt-0.5 w-5 h-5 rounded-full bg-green-50 flex items-center justify-center shrink-0">
                <Check className="w-3 h-3 text-green-600" />
              </span>
              <span className="text-gray-700">{b}</span>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-gray-200 bg-white p-4 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Included in</p>
              <p className="font-semibold text-gray-900">{targetPlan?.name}</p>
            </div>
            {delta > 0 && (
              <Badge variant="secondary" className="text-sm">
                {formatPKR(delta)}/month more than your {planLabel(effectiveTier, catalog)} plan
              </Badge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={() => navigate(createPageUrl('VendorPayment'))}>
            Upgrade to {planLabel(requiredTier, catalog)}
          </Button>
          <Button variant="outline" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
            Back
          </Button>
        </div>
      </div>
    </div>
  );
}