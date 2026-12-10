import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { Clock, AlertTriangle } from 'lucide-react';
import {
  getTrialStage, getTrialDaysLeft, getTrialEndDate,
  isDismissed, getDismissUntil,
} from '@/lib/trialStatus';
import DashboardBanner from './DashboardBanner';

// Escalation-driven trial banner. Warn variant while there's time (thin or
// urgent — dismissible), danger variant in the final days and after the
// trial ends (not dismissible). All escalation rules live in
// src/lib/trialStatus.js; only the presentation changed.
export default function TrialBanner({ user, canPersist = true, onUserUpdate }) {
  const navigate = useNavigate();
  const [locallyDismissed, setLocallyDismissed] = useState(false);
  const [persisting, setPersisting] = useState(false);

  if (!user) return null;
  const stage = getTrialStage(user);
  if (stage === 'normal') return null;
  if (locallyDismissed) return null;
  if (isDismissed(user, stage)) return null;

  const daysLeft = getTrialDaysLeft(user);
  const trialEnd = getTrialEndDate(user);
  const billingDateStr = trialEnd
    ? new Date(trialEnd).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : '';

  const addPayment = () => navigate(createPageUrl('VendorPayment'));
  const goBilling = () => navigate(`${createPageUrl('StoreSettings')}?tab=billing`);

  const handleDismiss = async () => {
    const until = getDismissUntil(stage);
    if (!until) return; // critical/blocked are not dismissible
    setLocallyDismissed(true);
    if (!canPersist) return; // admin viewing as vendor — don't write to admin's record
    setPersisting(true);
    try {
      await base44.auth.updateMe({ trial_banner_dismissed_until: until });
      onUserUpdate?.({ trial_banner_dismissed_until: until });
    } catch {
      /* ignore — banner is re-evaluated against the server on next load */
    }
    setPersisting(false);
  };

  // Days 0-2 and after the trial ends: danger banner, not dismissible.
  if (stage === 'critical' || stage === 'blocked') {
    return (
      <DashboardBanner
        variant="danger"
        icon={AlertTriangle}
        action={{ label: 'Add payment method', onClick: addPayment }}
      >
        <span className="font-semibold">
          {stage === 'critical'
            ? `Your trial ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} — add a payment method to avoid interruption.`
            : 'Your free trial has ended — add a payment method to activate your subscription.'}
        </span>
      </DashboardBanner>
    );
  }

  // Thin banner — neutral-days wording on the warn variant (days 30-8), or
  // urgent wording (days 7-3); both dismissible.
  const isUrgent = stage === 'urgent';
  const message = isUrgent
    ? `${daysLeft} days left in your trial · Add a payment method to keep your menu online`
    : `${daysLeft} days left in your free trial · Billing starts ${billingDateStr}`;

  return (
    <DashboardBanner
      variant="warn"
      icon={Clock}
      action={{ label: 'Add payment method', onClick: goBilling, disabled: persisting }}
      onDismiss={handleDismiss}
    >
      <span className="font-semibold">{message}</span>
    </DashboardBanner>
  );
}