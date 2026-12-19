import { describe, it, expect } from 'vitest';
import { computeAdminAction, ADMIN_ACTIONS } from '../base44/shared/adminActions.ts';

// All admin account controls must run through computeAdminAction — the same
// call site the manageVendorAdmin backend function uses — and the admin guard
// must refuse to compute ANY patch for a non-admin caller.

const NOW = Date.parse('2026-10-22T00:00:00Z');
const DAY = 86400000;

const VENDOR = {
  id: 'v1',
  trial_end_date: new Date(NOW + 5 * DAY).toISOString(),
  subscription_start_date: null,
};

function ctx(overrides = {}) {
  return { isAdmin: true, nowMs: NOW, vendor: VENDOR, ...overrides };
}

describe('admin guard (runs through the backend call site)', () => {
  it('a non-admin caller gets forbidden and no patch, for every action', () => {
    for (const action of ADMIN_ACTIONS) {
      const res = computeAdminAction({ action, days: 7, months: 1, package_type: 'standard' }, { isAdmin: false, nowMs: NOW, vendor: VENDOR });
      expect(res.error).toMatch(/admin/i);
      expect(res.userPatch).toBeUndefined();
      expect(res.profilePatch).toBeUndefined();
    }
  });

  it('an unauthenticated caller gets forbidden too', () => {
    const res = computeAdminAction({ action: 'disable_restaurant' }, { isAdmin: false, nowMs: NOW, vendor: VENDOR });
    expect(res.status).toBe(403);
  });

  it('unknown actions are rejected even for admins', () => {
    expect(computeAdminAction({ action: 'delete_vendor' }, ctx()).error).toBeTruthy();
  });
});

describe('extend_trial', () => {
  it('extends from the current trial end', () => {
    const res = computeAdminAction({ action: 'extend_trial', days: 14 }, ctx());
    expect(res.userPatch.trial_end_date).toBe(new Date(NOW + 19 * DAY).toISOString());
    expect(res.userPatch.is_trial_active).toBe(true);
  });

  it('an already-expired trial extends from today', () => {
    const expired = { ...VENDOR, trial_end_date: new Date(NOW - 10 * DAY).toISOString() };
    const res = computeAdminAction({ action: 'extend_trial', days: 30 }, { ...ctx(), vendor: expired });
    expect(res.userPatch.trial_end_date).toBe(new Date(NOW + 30 * DAY).toISOString());
  });

  it('rejects out-of-range day counts', () => {
    expect(computeAdminAction({ action: 'extend_trial', days: 0 }, ctx()).error).toBeTruthy();
    expect(computeAdminAction({ action: 'extend_trial', days: -5 }, ctx()).error).toBeTruthy();
    expect(computeAdminAction({ action: 'extend_trial', days: 400 }, ctx()).error).toBeTruthy();
    expect(computeAdminAction({ action: 'extend_trial' }, ctx()).error).toBeTruthy();
  });
});

describe('end_trial_now', () => {
  it('ends the trial immediately so the vendor becomes blocked', () => {
    const res = computeAdminAction({ action: 'end_trial_now' }, ctx());
    expect(res.userPatch.is_trial_active).toBe(false);
    expect(new Date(res.userPatch.trial_end_date).getTime()).toBe(NOW);
  });
});

describe('disable / enable restaurant', () => {
  it('disable flips the public profile to Preview Only', () => {
    const res = computeAdminAction({ action: 'disable_restaurant' }, ctx());
    expect(res.profilePatch).toEqual({ is_preview_mode: true });
  });

  it('enable restores customer ordering', () => {
    const res = computeAdminAction({ action: 'enable_restaurant' }, ctx());
    expect(res.profilePatch).toEqual({ is_preview_mode: false });
  });
});

describe('pause / resume orders', () => {
  it('pauses new orders for N days', () => {
    const res = computeAdminAction({ action: 'pause_orders', days: 7 }, ctx());
    expect(new Date(res.profilePatch.orders_paused_until).getTime()).toBe(NOW + 7 * DAY);
  });

  it('rejects out-of-range pause windows', () => {
    expect(computeAdminAction({ action: 'pause_orders', days: 0 }, ctx()).error).toBeTruthy();
    expect(computeAdminAction({ action: 'pause_orders', days: 120 }, ctx()).error).toBeTruthy();
  });

  it('resume clears the pause', () => {
    const res = computeAdminAction({ action: 'resume_orders' }, ctx());
    expect(res.profilePatch).toEqual({ orders_paused_until: null });
  });
});

describe('grant_subscription', () => {
  it('grants a package for N months and clears the trial', () => {
    const res = computeAdminAction({ action: 'grant_subscription', package_type: 'standard', months: 6 }, ctx());
    expect(res.userPatch.subscription_package).toBe('standard');
    expect(new Date(res.userPatch.subscription_expires).getTime()).toBe(NOW + 6 * 30 * DAY);
    expect(res.userPatch.is_trial_active).toBe(false);
    expect(res.userPatch.subscription_start_date).toBe(new Date(NOW).toISOString());
    expect(res.profilePatch.subscription_package).toBe('standard');
  });

  it('rejects invalid packages and month counts', () => {
    expect(computeAdminAction({ action: 'grant_subscription', package_type: 'enterprise', months: 1 }, ctx()).error).toBeTruthy();
    expect(computeAdminAction({ action: 'grant_subscription', package_type: 'standard', months: 0 }, ctx()).error).toBeTruthy();
    expect(computeAdminAction({ action: 'grant_subscription', package_type: 'standard', months: 60 }, ctx()).error).toBeTruthy();
  });
});

describe('set_package (update or downgrade)', () => {
  it('sets the exact package with an explicit expiry on account and profile', () => {
    const res = computeAdminAction(
      { action: 'set_package', package_type: 'all_in_one', expires: '2027-06-30' },
      ctx(),
    );
    expect(res.userPatch.subscription_package).toBe('all_in_one');
    expect(res.userPatch.subscription_expires).toBe(new Date('2027-06-30').toISOString());
    expect(res.userPatch.is_trial_active).toBe(false);
    expect(res.profilePatch).toEqual({
      subscription_package: 'all_in_one',
      subscription_expires: new Date('2027-06-30').toISOString(),
    });
  });

  it('downgrades — the chosen package REPLACES the stored one, never adds a term', () => {
    const res = computeAdminAction(
      { action: 'set_package', package_type: 'starter', expires: null },
      ctx({ vendor: { ...VENDOR, subscription_package: 'all_in_one', subscription_expires: '2027-01-18T00:00:00.000Z' } }),
    );
    expect(res.userPatch.subscription_package).toBe('starter');
    expect(res.userPatch.subscription_expires).toBeNull();
    expect(res.profilePatch.subscription_package).toBe('starter');
  });

  it('rejects an unknown package and an unparseable expiry', () => {
    expect(computeAdminAction({ action: 'set_package', package_type: 'enterprise' }, ctx()).error).toBeTruthy();
    expect(computeAdminAction({ action: 'set_package', package_type: 'standard', expires: 'not-a-date' }, ctx()).error).toBeTruthy();
  });
});