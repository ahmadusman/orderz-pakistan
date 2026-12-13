import React from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Lock } from 'lucide-react';
import { NAV_ITEMS_BY_ID, getPlanByTier } from '@/lib/vendorNav';
import { formatPKR } from '@/lib/plans';
import { effectivePlanTier } from '@/lib/trialStatus';
import usePlans from '@/hooks/usePlans';

// Shared plan-gate screen. The required plan, plan names and prices all come
// from the shared plan definition (src/lib/plans via vendorNav) — never a
// hardcoded plan name or price literal. A module renders this when
// isItemLocked(item, tier) is true, so the module's gate and the sidebar read
// the exact same source of truth.
export default function FeatureGateScreen({ moduleId, user, backPath = 'VendorDashboard' }) {
  const navigate = useNavigate();
  const { catalog } = usePlans();
  const item = NAV_ITEMS_BY_ID[moduleId];
  const currentTier = effectivePlanTier(user);
  const requiredTier = item?.minPlan || 'all_in_one';
  const currentPlan = getPlanByTier(currentTier, catalog);
  const targetPlan = getPlanByTier(requiredTier, catalog);
  const curPrice = currentPlan ? formatPKR(currentPlan.monthlyBillingPrice ?? currentPlan.annualTotal) : '';
  const tgtPrice = targetPlan ? formatPKR(targetPlan.monthlyBillingPrice ?? targetPlan.annualTotal) : '';

  return (
    <div className="p-6">
      <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl(backPath))} className="flex items-center gap-2 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </Button>
      <Card className="max-w-2xl mx-auto mt-20">
        <CardHeader>
          <CardTitle className="text-2xl">{item?.label || 'Feature'}</CardTitle>
          <CardDescription>Included in {targetPlan?.name}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-vd-body">{item?.description || 'Upgrade your plan to unlock this feature.'}</p>
          <div className="rounded-vd-control bg-vd-muted border border-vd-divider p-4 text-sm text-vd-body">
            Your <span className="font-semibold">{currentPlan?.name || 'Orderz Light'}</span> plan · {curPrice}
            <span className="mx-2 text-vd-meta">→</span>
            <span className="font-semibold">{targetPlan?.name}</span> · {tgtPrice}
          </div>
          <div className="flex gap-2">
            <Button className="bg-vd-accent hover:opacity-90" onClick={() => navigate(createPageUrl('VendorPayment'))}>
              <Lock className="w-4 h-4 mr-2" /> Upgrade to {targetPlan?.name}
            </Button>
            <Button variant="outline" onClick={() => navigate(createPageUrl(backPath))}>Back</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}