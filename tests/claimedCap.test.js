import { describe, it, expect } from 'vitest';

import { effectivePlanTier } from '@/lib/trialStatus';
import { resolveModuleGate } from '@/lib/moduleGate';
import { computeAdminAction } from '../base44/shared/adminActions.ts';
import { isEntitled } from '../base44/shared/planGating.ts';

const NOW = Date.now();

// A claimed restaurant (admin-created listing claimed via the Claim flow).
// Policy: claiming STARTS a store on Standard, but the stored package is the
// entitlement — a later All-in-One grant (paid upgrade or admin grant) must
// stick. The old permanent cap silently knocked it back to Standard, so the
// store kept asking a vendor who had paid to upgrade.
const CLAIMED_ALL_IN_ONE = {
  id: 'vendor-1',
  role: 'user',
  is_claimed_listing: true,
  subscription_package: 'all_in_one',
  is_trial_active: false,
};

// A claimed store that never upgraded — claimRestaurant writes 'standard'.
const CLAIMED_STANDARD = {
  id: 'vendor-2',
  role: 'user',
  is_claimed_listing: true,
  subscription_package: 'standard',
  is_trial_active: false,
};

describe('a claimed listing follows the package it was granted', () => {
  it('effectivePlanTier keeps an All-in-One grant on a claimed vendor', () => {
    expect(effectivePlanTier(CLAIMED_ALL_IN_ONE)).toBe('all_in_one');
  });

  it('module gate entitles All-in-One modules to a claimed All-in-One vendor', () => {
    for (const moduleId of ['kitchen', 'tables', 'kiosk', 'token', 'inventory', 'staff', 'invoicing', 'reports', 'waiter']) {
      const gate = resolveModuleGate(moduleId, CLAIMED_ALL_IN_ONE, {});
      expect(gate.status).toBe('entitled');
    }
  });

  it('backend entitlement honours the stored package', () => {
    for (const moduleId of ['kitchen', 'waiter', 'tables', 'pos_overrides']) {
      expect(isEntitled('all_in_one', moduleId)).toBe(true);
    }
    expect(isEntitled('all_in_one', 'pos')).toBe(true);
  });

  it('a claimed store that never upgraded stays on Standard and is locked out of All-in-One modules', () => {
    expect(effectivePlanTier(CLAIMED_STANDARD)).toBe('standard');
    expect(resolveModuleGate('tables', CLAIMED_STANDARD, {}).status).toBe('locked');
    expect(resolveModuleGate('kitchen', CLAIMED_STANDARD, {}).status).toBe('locked');
    // Standard modules and POS stay available on Standard.
    for (const moduleId of ['orders', 'menu_items', 'crm', 'loyalty', 'coupons', 'delivery', 'pos']) {
      expect(resolveModuleGate(moduleId, CLAIMED_STANDARD, {}).status).toBe('entitled');
    }
  });

  it('a blocked trial still reads starter', () => {
    expect(effectivePlanTier({
      ...CLAIMED_ALL_IN_ONE,
      trial_end_date: new Date(NOW - 86400000).toISOString(),
    })).toBe('starter');
  });

  it('admin grant_subscription honours all_in_one for a claimed vendor', () => {
    const res = computeAdminAction(
      { action: 'grant_subscription', package_type: 'all_in_one', months: 3 },
      { isAdmin: true, nowMs: NOW, vendor: { id: 'v1' }, isClaimed: true },
    );
    expect(res.userPatch.subscription_package).toBe('all_in_one');
    expect(res.profilePatch.subscription_package).toBe('all_in_one');
  });

  it('admin grant_subscription honours all_in_one for non-claimed vendors', () => {
    const res = computeAdminAction(
      { action: 'grant_subscription', package_type: 'all_in_one', months: 3 },
      { isAdmin: true, nowMs: NOW, vendor: { id: 'v1' }, isClaimed: false },
    );
    expect(res.userPatch.subscription_package).toBe('all_in_one');
  });
});