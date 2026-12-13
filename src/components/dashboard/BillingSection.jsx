import React from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl, formatPackageName } from '@/utils';
import { normalizePackage } from '@/lib/packageTier';
import { planPrice } from '@/lib/plans';
import { getPlanByTier } from '@/lib/vendorNav';
import usePlans from '@/hooks/usePlans';
import { getTrialEndDate } from '@/lib/trialStatus';
import SubscriptionStatusCard from './SubscriptionStatusCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CreditCard, Crown, FileText, Calendar, DollarSign } from 'lucide-react';

// Full billing detail view shown under Settings → Billing. Everything that
// used to live on the Dashboard (plan, trial, billing dates) lives here now.
export default function BillingSection({ user }) {
  const navigate = useNavigate();
  // The plan and its price come from PlatformSettings.packages, so a price the
  // admin edits is the price this vendor's billing summary shows.
  const { catalog } = usePlans();
  if (!user) return null;

  const pkg = normalizePackage(user.subscription_package);
  const isUnclaimed = !!user._is_unclaimed_listing;
  const effectivePackage = isUnclaimed ? 'standard' : pkg;
  const plan = getPlanByTier(effectivePackage, catalog);
  const isYearly = !!user.is_yearly_subscriber;

  const trialEnd = getTrialEndDate(user);
  const firstChargeStr = trialEnd
    ? new Date(trialEnd).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : null;

  const nextChargeLabel = plan
    ? (() => {
        const p = planPrice(plan, isYearly ? 'yearly' : 'monthly');
        return `${p.main}${p.period ? ` ${p.period}` : ''}`;
      })()
    : '—';

  return (
    <div className="space-y-6">
      <SubscriptionStatusCard user={user} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-vd-accent" /> Billing summary
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Row label="Current plan" value={plan?.name || formatPackageName(effectivePackage)} />
          <Row label="Billing cycle" value={isYearly ? 'Yearly' : 'Monthly'} />
          <Row label="Next charge" value={nextChargeLabel} />
          {firstChargeStr && (
            <Row
              label={<span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" /> First charge</span>}
              value={firstChargeStr}
            />
          )}
        </CardContent>
      </Card>

      <div className="grid sm:grid-cols-3 gap-4">
        <ActionCard
          icon={<CreditCard className="w-6 h-6 text-vd-meta" />}
          title="Payment method"
          subtitle="Add or update your card"
          onClick={() => navigate(createPageUrl('VendorPayment'))}
        />
        <ActionCard
          icon={<Crown className="w-6 h-6 text-vd-meta" />}
          title="Compare plans"
          subtitle="Upgrade or downgrade"
          onClick={() => navigate(createPageUrl('VendorPayment'))}
        />
        <ActionCard
          icon={<FileText className="w-6 h-6 text-vd-meta" />}
          title="Invoice history"
          subtitle="View past invoices"
          onClick={() => navigate(createPageUrl('InvoiceManagement'))}
        />
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-vd-meta">{label}</span>
      <span className="font-semibold text-vd-text">{value}</span>
    </div>
  );
}

function ActionCard({ icon, title, subtitle, onClick }) {
  return (
    <Card
      className="rounded-vd-card border-vd-border shadow-none hover:border-vd-accent transition cursor-pointer"
      onClick={onClick}
    >
      <CardContent className="p-5">
        <div className="mb-2">{icon}</div>
        <p className="font-semibold text-vd-text">{title}</p>
        <p className="text-sm text-vd-meta">{subtitle}</p>
      </CardContent>
    </Card>
  );
}