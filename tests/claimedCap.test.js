import { describe, it, expect } from 'vitest';

import { capClaimedPackage } from '@/lib/packageTier';
import { effectivePlanTier } from '@/lib/trialStatus';
import { resolveModuleGate } from '@/lib/moduleGate';
import { computeAdminAction } from '../base44/shared/adminActions.ts';
import { isEntitledCapped, capClaimed } from '../base44/shared/planGating.ts';

const NOW = Date.now();

// A claimed restaurant (admin-created listing claimed via the Claim flow) whose
// stored package somehow reads all_in_one. The policy: claimed restaurants get
// ONLY the Standard package — no All-in-One feature may ever resolve.
const CLAIMED_USER = {
  id: 'vendor-1',
  role: 'user',
  is_claimed_listing: true,
  subscription_package: 'all_in_one',
  is_trial_active: false,
};

describe('claimed restaurants are capped at Standard', () => {
  it('capClaimedPackage downgrades all_in_one to standard for claimed vendors', () => {
    expect(capClaimedPackage('all_in_one', true)).toBe('standard');
    expect(capClaimedPackage('all_in_one_package', true)).toBe('standard');
    expect(capClaimedPackage('standard', true)).toBe('standard');
    expect(capClaimedPackage('starter', true)).toBe('starter');
  });

  it('leaves non-claimed vendors untouched', () => {
    expect(capClaimedPackage('all_in_one', false)).toBe('all_in_one');
    expect(capClaimedPackage('all_in_one', undefined)).toBe('all_in_one');
  });

  it('effectivePlanTier (the tier every dashboard gate reads) caps a claimed all_in_one vendor', () => {
    expect(effectivePlanTier(CLAIMED_USER)).toBe('standard');
  });

  it('module gate locks All-in-One modules for a claimed all_in_one vendor', () => {
    for (const moduleId of ['kitchen', 'tables', 'kiosk', 'token', 'inventory', 'staff', 'invoicing', 'reports', 'waiter']) {
      const gate = resolveModuleGate(moduleId, CLAIMED_USER, {});
      expect(gate.status).toBe('locked');
    }
  });

  it('module gate still grants Standard modules to a claimed all_in_one vendor', () => {
    for (const moduleId of ['orders', 'menu_items', 'crm', 'loyalty', 'coupons', 'delivery']) {
      const gate = resolveModuleGate(moduleId, CLAIMED_USER, {});
      expect(gate.status).toBe('entitled');
    }
  });

  it('backend POS gating (managePOSTerminal call site) refuses All-in-One modules to claimed vendors', () => {
    for (const moduleId of ['kitchen', 'waiter', 'tables', 'pos_overrides']) {
      expect(isEntitledCapped('all_in_one', moduleId, true)).toBe(false);
    }
    // pos itself is a Starter module — the Standard cap still keeps it on
    expect(isEntitledCapped('all_in_one', 'pos', true)).toBe(true);
    // non-claimed all_in_one still works — the cap is claim-specific
    expect(isEntitledCapped('all_in_one', 'pos', false)).toBe(true);
    expect(capClaimed('all_in_one', true)).toBe('standard');
  });

  it('a claimed vendor with an active trial is still capped, but a blocked trial still reads starter', () => {
    expect(effectivePlanTier({ ...CLAIMED_USER, is_trial_active: true, trial_end_date: new Date(NOW + 10 * 86400000).toISOString() })).toBe('standard');
    expect(effectivePlanTier({ ...CLAIMED_USER, trial_end_date: new Date(NOW - 86400000).toISOString(), subscription_package: 'all_in_one' })).toBe('starter');
  });

  it('admin grant_subscription coerces all_in_one to standard for a claimed vendor (computeAdminAction call site)', () => {
    const res = computeAdminAction(
      { action: 'grant_subscription', package_type: 'all_in_one', months: 3 },
      { isAdmin: true, nowMs: NOW, vendor: { id: 'v1' }, isClaimed: true },
    );
    expect(res.userPatch.subscription_package).toBe('standard');
    expect(res.profilePatch.subscription_package).toBe('standard');
    expect(res.summary).toMatch(/capped at Standard/i);
  });

  it('admin grant_subscription still honours all_in_one for non-claimed vendors', () => {
    const res = computeAdminAction(
      { action: 'grant_subscription', package_type: 'all_in_one', months: 3 },
      { isAdmin: true, nowMs: NOW, vendor: { id: 'v1' }, isClaimed: false },
    );
    expect(res.userPatch.subscription_package).toBe('all_in_one');
  });
});