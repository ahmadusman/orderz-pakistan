// Pure trial-health logic — the SINGLE SOURCE OF TRUTH for which onboarding
// steps a vendor has completed, stall detection, and call-list scoring.
//
// Imported by BOTH the admin backend function (base44/functions/trialHealth)
// AND the vendor-facing SetupChecklist, so the two surfaces can never drift.
// No SDK, React, or localStorage imports here — this module is pure data logic.

export const SETUP_STEPS = [
  { id: 'menu', title: 'Add your menu items' },
  { id: 'delivery', title: 'Set your delivery zones' },
  { id: 'payments', title: 'Connect your payments' },
  { id: 'design', title: 'Customise your look' },
  { id: 'share', title: 'Share your menu link' },
];

// Step completion, derived from real account state — never a manual tick.
// ctx = { menuItemCount, vendorProfile, linkShared, isPickupOnly }
export function isStepDone(stepId: string, ctx: any): boolean {
  switch (stepId) {
    case 'menu':
      return (ctx.menuItemCount || 0) >= 1;
    case 'delivery': {
      const p = ctx.vendorProfile;
      if (!p) return false;
      if (ctx.isPickupOnly) return true; // explicitly pickup-only satisfies delivery setup
      if (p.vendor_delivery_zone_type === 'polygon') return (p.vendor_delivery_zone_polygon?.length || 0) > 0;
      return (p.vendor_delivery_radius || 0) > 0;
    }
    case 'payments': {
      const pm = ctx.vendorProfile?.vendor_payment_methods || {};
      return !!(pm.square?.enabled || pm.cash_on_delivery?.enabled || pm.card_on_delivery?.enabled || pm.bank_transfer?.enabled);
    }
    case 'design': {
      const dc = ctx.vendorProfile?.design_config || {};
      return !!(dc.primary_color || dc.layout_variant || dc.theme || dc.font_family || dc.header_layout);
    }
    case 'share':
      return !!ctx.linkShared;
    default:
      return false;
  }
}

export function evaluateSetup(ctx: any) {
  const steps = SETUP_STEPS.map((s) => ({ ...s, done: isStepDone(s.id, ctx) }));
  const completed = steps.filter((s) => s.done).length;
  const firstIncomplete = steps.findIndex((s) => !s.done);
  const reachedStep = firstIncomplete === -1 ? SETUP_STEPS.length : firstIncomplete;
  return {
    steps,
    completed,
    reachedStep,
    allDone: completed === SETUP_STEPS.length,
    currentStepId: firstIncomplete === -1 ? null : SETUP_STEPS[firstIncomplete].id,
  };
}

export const STALL_HOURS = 48;
export const QUIET_HOURS = 24;
const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;

export function hoursSince(ts: number | null, now: number): number | null {
  if (!ts) return null;
  return (now - ts) / HOUR_MS;
}

export interface TrialAccount {
  now: number;
  signupAt: number | null;
  trialDaysLeft: number | null;
  reachedStep: number;
  completed: number;
  allDone: boolean;
  lastProgressAt: number | null;
  lastActivityAt: number | null;
  orderCount: number;
  lastOrderAt: number | null;
  designOpenedButNoMenu: boolean;
  converted: boolean;
  followUpDue: boolean;
  setupSteps?: { id: string; done: boolean }[];
}

// Each pattern implies a different conversation — return a talking point, not a script.
export function detectPattern(a: TrialAccount): { id: string; label: string; talkingPoint: string } | null {
  const now = a.now;
  const sinceSignupH = hoursSince(a.signupAt, now);
  const setup = a.setupSteps;
  const didAnything = (a.completed > 0) || (a.orderCount > 0) ||
    (a.lastActivityAt && a.signupAt && a.lastActivityAt !== a.signupAt);

  if (!didAnything && sinceSignupH !== null && sinceSignupH > 24) {
    return { id: 'never_returned', label: 'Signed up, never returned',
      talkingPoint: 'Did the signup make sense for their setup? Find out what stopped them in the first session.' };
  }
  if (setup && setup.find((s) => s.id === 'menu')?.done && !setup.find((s) => s.id === 'payments')?.done) {
    return { id: 'menu_no_payment', label: 'Menu added, no payment connected',
      talkingPoint: 'They built the menu but hesitated at payments — usually a money or trust worry. Walk them through Square or bank transfer; it takes 5 minutes.' };
  }
  if (setup && setup.find((s) => s.id === 'payments')?.done && !setup.find((s) => s.id === 'share')?.done) {
    return { id: 'payment_no_share', label: 'Payment connected, link never shared',
      talkingPoint: "They're ready to sell but haven't launched. Help them post the link on WhatsApp/Instagram and print the table QR." };
  }
  if (setup && setup.find((s) => s.id === 'share')?.done && a.orderCount === 0 && sinceSignupH !== null && sinceSignupH > 24 * 5) {
    return { id: 'share_no_orders', label: 'Link shared, no orders after 5 days',
      talkingPoint: 'The link is out but nobody ordered — likely needs a launch push or the link is hard to find. Suggest a first-order promo.' };
  }
  if (a.orderCount >= 3 && a.lastOrderAt && hoursSince(a.lastOrderAt, now)! > 24 * 10) {
    return { id: 'orders_stopped', label: 'Orders stopped',
      talkingPoint: 'Orders came in then dried up — something broke (link down, hours wrong, bad review). Ask what changed and check their live menu.' };
  }
  if (a.designOpenedButNoMenu) {
    return { id: 'design_no_menu', label: 'Customised look, no menu yet',
      talkingPoint: 'They spent time on design before adding items. Gently steer: a beautiful menu with no items sells nothing — add 5 bestsellers first.' };
  }
  return null;
}

// A stall = a step incomplete for >48h after the previous step was completed,
// with no login in the last 24h.
export function isStalled(a: TrialAccount): boolean {
  if (a.allDone) return false;
  const sinceProgressH = hoursSince(a.lastProgressAt, a.now);
  const sinceActivityH = hoursSince(a.lastActivityAt, a.now);
  if (sinceProgressH === null) return false;
  return sinceProgressH > STALL_HOURS && (sinceActivityH === null || sinceActivityH > QUIET_HOURS);
}

// Stall score — higher = call sooner.
export function computeStallScore(a: TrialAccount): number {
  let score = 0;
  if (isStalled(a)) score += 40;
  score += (a.completed || 0) * 8; // further along = better prospect
  if (a.trialDaysLeft != null) {
    if (a.trialDaysLeft <= 3) score += 35;
    else if (a.trialDaysLeft <= 7) score += 20;
    else if (a.trialDaysLeft <= 14) score += 8;
  }
  const sinceActivityH = hoursSince(a.lastActivityAt, a.now);
  if (sinceActivityH != null && sinceActivityH > 24 * 3 && (a.completed || 0) > 0) score += 15;
  if (a.followUpDue) score += 25;
  if (a.converted) return 0;
  // tyre-kickers (signed up, never returned) are deprioritised, not deleted
  return Math.round(score);
}