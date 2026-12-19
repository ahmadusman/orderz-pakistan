// Single source of truth for free-trial escalation rules.
// Every surface that shows trial/billing messaging (dashboard banner, billing
// section) reads days-remaining and the escalation stage from here so the
// rules can never drift between components.
//
// Stages:
//   normal   — trial active, 8+ days left  → thin neutral banner (dismissible, 7d cooldown)
//   urgent   — trial active, 3-7 days left → thin amber banner (dismissible, 24h cooldown)
//   critical — trial active, 0-2 days left→ prominent red card (NOT dismissible)
//   blocked  — trial ended, no active sub  → persistent red card (NOT dismissible)

import { normalizePackage, capClaimedPackage } from '@/lib/packageTier';

const DAY_MS = 24 * 60 * 60 * 1000;

// Trial end timestamp (ms). Uses trial_end_date when present so the post-trial
// "blocked" state still triggers after the platform flips is_trial_active off.
export function getTrialEndDate(user) {
  if (!user) return null;
  if (user.trial_end_date) return new Date(user.trial_end_date).getTime();
  if (!user.is_trial_active) return null;
  const start = user.trial_start_date ? new Date(user.trial_start_date).getTime() : Date.now();
  return start + 30 * DAY_MS;
}

export function getTrialDaysLeft(user) {
  const end = getTrialEndDate(user);
  if (!end) return 0;
  const remainingMs = end - Date.now();
  if (remainingMs <= 0) return 0;
  return Math.max(1, Math.ceil(remainingMs / DAY_MS));
}

export function hasActiveSubscription(user) {
  if (!user) return false;
  if (user.stripe_subscription_id) return true;
  if (user.subscription_expires && new Date(user.subscription_expires).getTime() > Date.now()) return true;
  return false;
}

// 'normal' | 'urgent' | 'critical' | 'blocked'
export function getTrialStage(user) {
  if (!user) return 'normal';
  const end = getTrialEndDate(user);
  if (!end) return 'normal'; // no trial on record
  const trialEnded = Date.now() >= end;
  const pkg = normalizePackage(user.subscription_package);
  const requiresPayment = pkg === 'standard' || pkg === 'all_in_one';
  if (trialEnded && !hasActiveSubscription(user) && requiresPayment) return 'blocked';
  if (!user.is_trial_active) return 'normal';
  const days = getTrialDaysLeft(user);
  if (days <= 0) return 'blocked';
  if (days >= 8) return 'normal';
  if (days >= 3) return 'urgent';
  return 'critical';
}

// The tier a vendor is ENTITLED to act on right now. An expired trial with no
// active subscription downgrades to the free 'starter' tier — this is the
// enforcement behind the red banner: every plan gate (module routes, sidebar,
// gate screens) reads the tier through here, so a trial that ended without
// payment locks every paid feature until the vendor subscribes.
export function effectivePlanTier(user) {
  if (!user) return 'starter';
  // The platform owner is never locked out by plan gating. An admin account has
  // no subscription of its own, so it resolved to 'starter' and every paid
  // module showed up locked/grey on the admin's own dashboard after a reload.
  if (user.role === 'admin') return 'all_in_one';
  if (getTrialStage(user) === 'blocked') return 'starter';
  // An admin-created listing has no User record: the effective user is built
  // from its PublicVendorProfile, so the package the admin set ON THE LISTING is
  // the entitlement (forcing 'standard' here locked All-in-One modules for a
  // listing whose own package read all_in_one). The claimed-restaurant cap still
  // applies — claimRestaurant sets is_claimed_listing — so a restaurant that
  // claims a listing stays Standard until it pays.
  return capClaimedPackage(user.subscription_package, user.is_claimed_listing);
}

// How long a dismissal suppresses the banner, per stage. critical/blocked are
// not dismissible (0 → no suppression written).
export const DISMISS_COOLDOWN_MS = {
  normal: 7 * DAY_MS,
  urgent: 24 * 60 * 60 * 1000, // 24 hours
  critical: 0,
  blocked: 0,
};

export function isDismissed(user, stage) {
  if (stage === 'critical' || stage === 'blocked') return false;
  const until = user?.trial_banner_dismissed_until ? new Date(user.trial_banner_dismissed_until).getTime() : 0;
  return until > Date.now();
}

export function getDismissUntil(stage) {
  const ms = DISMISS_COOLDOWN_MS[stage] || 0;
  return ms > 0 ? new Date(Date.now() + ms).toISOString() : null;
}