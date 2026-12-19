import { describe, it, expect, beforeEach } from 'vitest';

import { isItemLocked, NAV_ITEMS_BY_ID, MODULE_ADMIN_FLAG, minPlanFor } from '@/lib/vendorNav';
import { normalizePackage } from '@/lib/packageTier';
import { PLANS, PLANS_BY_ID, getModulePlanMap, getPlanCatalog } from '@/lib/plans';
import { packageDisplayName, isValidSubscriptionPackage, CANONICAL_PACKAGE_IDS } from '@/lib/planOptions';
import { resolveModuleGate, isModuleAdminDisabled } from '@/lib/moduleGate';
import { effectivePlanTier } from '@/lib/trialStatus';
import {
  MODULE_MIN_PLAN as BACKEND_MIN_PLAN,
  MODULE_ADMIN_FLAG as BACKEND_ADMIN_FLAG,
  isEntitled as beIsEntitled,
  isAdminDisabled as beIsAdminDisabled,
  deriveModuleMinPlan,
  moduleMinPlanMap,
} from '../base44/shared/planGating.ts';

const allItems = Object.values(NAV_ITEMS_BY_ID);

describe('plan gating', () => {
  it('every nav item declares a known minPlan tier', () => {
    expect(allItems.length).toBeGreaterThan(0);
    for (const item of allItems) {
      expect(['starter', 'standard', 'all_in_one']).toContain(item.minPlan);
    }
  });

  it('an All-in-One vendor is never gated from an All-in-One feature', () => {
    const aios = allItems.filter((i) => i.minPlan === 'all_in_one');
    expect(aios.length).toBeGreaterThan(0);
    for (const item of aios) {
      expect(isItemLocked(item, 'all_in_one')).toBe(false);
    }
  });

  it('a Starter vendor cannot reach Standard or All-in-One features', () => {
    for (const item of allItems) {
      if (item.minPlan === 'starter') {
        expect(isItemLocked(item, 'starter')).toBe(false);
      } else {
        expect(isItemLocked(item, 'starter')).toBe(true);
      }
    }
  });

  it('a Standard vendor reaches Standard features but not All-in-One', () => {
    for (const item of allItems) {
      if (item.minPlan === 'all_in_one') {
        expect(isItemLocked(item, 'standard')).toBe(true);
      } else {
        expect(isItemLocked(item, 'standard')).toBe(false);
      }
    }
  });

  // ── Config drives access ────────────────────────────────────────────────
  // included_modules[] (admin Packages & Pricing) IS the access definition;
  // the hardcoded maps are only the seeded default. Both sides derive the SAME
  // map from the same config, so frontend and backend cannot drift.
  const seedFromDefaults = () => {
    const keys = { starter: 'starter', standard: 'standard_paid', all_in_one: 'all_in_one_package' };
    return Object.entries(keys).map(([tier, key]) => ({
      key,
      is_active: true,
      included_modules: Object.entries(BACKEND_MIN_PLAN)
        .filter(([, t]) => t === tier)
        .map(([id]) => id),
    }));
  };

  it('frontend and backend derive the same module map from the package config', () => {
    const packages = seedFromDefaults();
    expect(getModulePlanMap({ packages })).toEqual(deriveModuleMinPlan(packages));
    // The seeded config reproduces today's gating exactly.
    for (const item of allItems) {
      const derived = deriveModuleMinPlan(packages)[item.id];
      if (derived) expect(derived).toBe(item.minPlan);
    }
  });

  it('moving a module onto a cheaper package unlocks it on both sides', () => {
    const packages = seedFromDefaults();
    const starter = packages.find((p) => p.key === 'starter');
    starter.included_modules = [...starter.included_modules, 'kitchen'];

    expect(getModulePlanMap({ packages }).kitchen).toBe('starter');
    expect(moduleMinPlanMap({ packages }).kitchen).toBe('starter');

    const kitchen = NAV_ITEMS_BY_ID.kitchen;
    expect(minPlanFor(kitchen)).toBe('starter');
    expect(isItemLocked(kitchen, 'starter')).toBe(false);
    expect(beIsEntitled('starter', 'kitchen', { packages })).toBe(true);

    // Moving it back removes the access again.
    const back = seedFromDefaults();
    expect(moduleMinPlanMap({ packages: back }).kitchen).toBe('all_in_one');
    expect(beIsEntitled('starter', 'kitchen', { packages: back })).toBe(false);

    // Leave the live cache as the seeded defaults for the other tests.
    getModulePlanMap({ packages: back });
  });

  it('a module no package lists keeps its seeded default', () => {
    expect(moduleMinPlanMap({ packages: [] }).kitchen).toBe('all_in_one');
    expect(moduleMinPlanMap({ packages: [] }).loyalty).toBe('standard');
  });

  it('normalizePackage maps legacy tiers onto the 3-tier model', () => {
    expect(normalizePackage('standard_plus')).toBe('standard');
    expect(normalizePackage('prime_plus')).toBe('all_in_one');
    expect(normalizePackage(null)).toBe('starter');
    expect(normalizePackage('all_in_one')).toBe('all_in_one');
  });

  // ── Trial enforcement: an expired unpaid trial reads as Starter ────────────
  // Tested through the REAL call site (resolveModuleGate), not the helper.
  describe('trial ended without payment (effectivePlanTier)', () => {
    const allInOneModule = allItems.find((i) => i.minPlan === 'all_in_one');

    it('locks paid modules once the trial ends and nothing was paid', () => {
      const user = {
        subscription_package: 'all_in_one',
        is_trial_active: false,
        trial_end_date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      };
      expect(effectivePlanTier(user)).toBe('starter');
      const gate = resolveModuleGate(allInOneModule.id, user, null);
      expect(gate.status).toBe('locked');
    });

    it('keeps every module open while the trial is still running', () => {
      const user = {
        subscription_package: 'all_in_one',
        is_trial_active: true,
        trial_end_date: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      };
      expect(effectivePlanTier(user)).toBe('all_in_one');
      expect(resolveModuleGate(allInOneModule.id, user, null).status).toBe('entitled');
    });

    it('keeps every module open when the trial ended but a subscription is active', () => {
      const user = {
        subscription_package: 'all_in_one',
        is_trial_active: false,
        trial_end_date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        subscription_expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      };
      expect(effectivePlanTier(user)).toBe('all_in_one');
      expect(resolveModuleGate(allInOneModule.id, user, null).status).toBe('entitled');
    });

    it('changes nothing for a vendor with no trial on record', () => {
      const user = { subscription_package: 'standard' };
      expect(effectivePlanTier(user)).toBe('standard');
      expect(resolveModuleGate(allInOneModule.id, user, null).status).toBe('locked');
    });

    it('an unclaimed listing honours the package the admin set on it', () => {
      // The pseudo-user useEffectiveVendor builds from the PublicVendorProfile:
      // no User record, so no trial fields — the listing's package is the plan.
      const user = { subscription_package: 'all_in_one', _is_unclaimed_listing: true };
      expect(effectivePlanTier(user)).toBe('all_in_one');
      expect(resolveModuleGate(allInOneModule.id, user, null).status).toBe('entitled');
    });

    it('a CLAIMED listing keeps the package it was granted', () => {
      // Claiming starts a store on Standard, but a later All-in-One grant must
      // stick — otherwise a store that paid is told to upgrade forever.
      const user = { subscription_package: 'all_in_one', is_claimed_listing: true };
      expect(effectivePlanTier(user)).toBe('all_in_one');
    });
  });

  it('the canonical plans carry the current cadence and ascending yearly prices', () => {
    // Orderz Light is yearly-only; All-in-One is the only plan with both cadences.
    expect(PLANS_BY_ID.starter.priceMonthly).toBeNull();
    expect(PLANS_BY_ID.allinone.priceMonthly).not.toBeNull();
    // Upgrading costs more per year.
    expect(PLANS_BY_ID.starter.annualTotal).toBeLessThan(PLANS_BY_ID.allinone.annualTotal);
    // Standard is retired: hidden, priced as All-in-One for existing subscribers.
    expect(PLANS_BY_ID.standard.isHidden).toBe(true);
    expect(PLANS_BY_ID.standard.annualTotal).toBe(PLANS_BY_ID.allinone.annualTotal);
  });
});

const gatedItems = allItems.filter((i) => i.minPlan !== 'starter');

describe('route guard (resolveModuleGate)', () => {
  it('refuses a Starter vendor for every Standard and All-in-One module', () => {
    const starterUser = { id: 'u_starter', subscription_package: 'starter' };
    for (const item of gatedItems) {
      const r = resolveModuleGate(item.id, starterUser, null);
      expect(r.status, `${item.id} should be locked for Starter`).toBe('locked');
    }
  });

  it('admits an All-in-One vendor to every module', () => {
    const aioUser = { id: 'u_aio', subscription_package: 'all_in_one' };
    for (const item of allItems) {
      const r = resolveModuleGate(item.id, aioUser, null);
      expect(r.status, `${item.id} should be entitled for All-in-One`).toBe('entitled');
    }
  });

  it('refuses an admin-disabled module even when the plan includes it', () => {
    const aioUser = { id: 'u_aio', subscription_package: 'all_in_one' };
    const ps = { feature_flags: { pos_system_enabled: false } };
    expect(resolveModuleGate('pos', aioUser, ps).status).toBe('admin_disabled');
    // a different admin-flagged module whose flag is still on stays entitled
    expect(resolveModuleGate('kitchen', aioUser, ps).status).toBe('entitled');
  });

  it('returns admin_disabled (not locked) so the unavailable screen shows, not the upgrade screen', () => {
    const aioUser = { id: 'u_aio', subscription_package: 'all_in_one' };
    const ps = { feature_flags: { pos_system_enabled: false } };
    const r = resolveModuleGate('pos', aioUser, ps);
    expect(r.status).not.toBe('locked');
    expect(r.status).toBe('admin_disabled');
  });

  it('treats a per-vendor override of false as admin-disabled, and true re-enables a system-disabled module', () => {
    const aioUser = { id: 'u_aio', subscription_package: 'all_in_one' };
    const off = { feature_flags: { pos_system_enabled: true }, vendor_feature_overrides: { u_aio: { pos_system_enabled: false } } };
    expect(resolveModuleGate('pos', aioUser, off).status).toBe('admin_disabled');
    const on = { feature_flags: { pos_system_enabled: false }, vendor_feature_overrides: { u_aio: { pos_system_enabled: true } } };
    expect(resolveModuleGate('pos', aioUser, on).status).toBe('entitled');
  });

  it('evaluates the impersonated vendor plan under admin impersonation, not the admin own plan', () => {
    const adminOwnProfile = { id: 'admin', subscription_package: 'all_in_one' };
    const impersonatedVendor = { id: 'vendor_starter', subscription_package: 'starter' };
    // useEffectiveVendor returns the impersonated vendor; the guard must use it.
    // 'kitchen' is still All-in-One only, so a Starter vendor stays locked.
    expect(resolveModuleGate('kitchen', impersonatedVendor, null).status).toBe('locked');
    // Sanity: the admin's own plan would have entitled — proving the guard did NOT use it.
    expect(resolveModuleGate('kitchen', adminOwnProfile, null).status).toBe('entitled');
  });

  it('a Standard vendor is admitted to Standard modules but locked from All-in-One', () => {
    const stdUser = { id: 'u_std', subscription_package: 'standard' };
    for (const item of allItems) {
      const r = resolveModuleGate(item.id, stdUser, null);
      expect(r.status, `${item.id} for Standard`).toBe(item.minPlan === 'all_in_one' ? 'locked' : 'entitled');
    }
  });
});

describe('backend / frontend gating parity', () => {
  it('backend MODULE_MIN_PLAN matches frontend NAV_ITEMS_BY_ID minPlan', () => {
    for (const item of allItems) {
      expect(BACKEND_MIN_PLAN[item.id]).toBe(item.minPlan);
    }
    for (const id of Object.keys(BACKEND_MIN_PLAN)) {
      expect(NAV_ITEMS_BY_ID[id]).toBeDefined();
    }
  });

  it('backend MODULE_ADMIN_FLAG matches frontend MODULE_ADMIN_FLAG (same ids, same keys)', () => {
    // Both maps are DERIVED — frontend from featureRegistry, backend from
    // MODULE_MIN_PLAN minus the core modules — so this only passes while both
    // cover exactly the same set of module ids.
    expect(BACKEND_ADMIN_FLAG).toEqual(MODULE_ADMIN_FLAG);
    expect(Object.keys(BACKEND_ADMIN_FLAG).sort()).toEqual(Object.keys(MODULE_ADMIN_FLAG).sort());
  });

  it('every non-core module has a flag key, and core modules have none', () => {
    const CORE = ['dashboard', 'orders', 'menu_items', 'settings'];
    for (const item of allItems) {
      if (CORE.includes(item.id)) {
        expect(MODULE_ADMIN_FLAG[item.id], item.id).toBeUndefined();
        expect(BACKEND_ADMIN_FLAG[item.id], item.id).toBeUndefined();
      } else {
        expect(MODULE_ADMIN_FLAG[item.id], item.id).toBeTruthy();
        expect(BACKEND_ADMIN_FLAG[item.id], item.id).toBe(MODULE_ADMIN_FLAG[item.id]);
      }
    }
  });

  it('flag keys keep the three live legacy keys and otherwise follow id_enabled', () => {
    const LEGACY = {
      pos: 'pos_system_enabled',
      kitchen: 'kitchen_display_enabled',
      tables: 'table_management_enabled',
    };
    for (const [id, flagKey] of Object.entries(MODULE_ADMIN_FLAG)) {
      expect(flagKey, id).toBe(LEGACY[id] || `${id}_enabled`);
      expect(BACKEND_ADMIN_FLAG[id], id).toBe(flagKey);
    }
    // The three live keys must still resolve to the exact strings already stored.
    expect(MODULE_ADMIN_FLAG.pos).toBe('pos_system_enabled');
    expect(MODULE_ADMIN_FLAG.kitchen).toBe('kitchen_display_enabled');
    expect(MODULE_ADMIN_FLAG.tables).toBe('table_management_enabled');
  });

  it('backend isEntitled agrees with the frontend tier rank', () => {
    expect(beIsEntitled('starter', 'pos')).toBe(true);
    expect(beIsEntitled('standard', 'pos')).toBe(true);
    expect(beIsEntitled('all_in_one', 'pos')).toBe(true);
    expect(beIsEntitled('all_in_one', 'kitchen')).toBe(true);
    expect(beIsEntitled('standard', 'crm')).toBe(true);
  });

  it('backend isAdminDisabled mirrors the dashboard logic', () => {
    expect(beIsAdminDisabled({ feature_flags: { pos_system_enabled: false } }, 'u1', 'pos')).toBe(true);
    expect(beIsAdminDisabled({ feature_flags: { pos_system_enabled: false } }, 'u1', 'kitchen')).toBe(false);
    expect(beIsAdminDisabled({ feature_flags: { kitchen_display_enabled: false } }, 'u1', 'kitchen')).toBe(true);
    expect(beIsAdminDisabled({ vendor_feature_overrides: { u1: { pos_system_enabled: true } } }, 'u1', 'pos')).toBe(false);
  });

  it('frontend isModuleAdminDisabled and backend isAdminDisabled agree on EVERY module', () => {
    // The five states the rule distinguishes, per module: nothing set, system
    // on/off, and an override that beats the system flag either way.
    const statesFor = (flagKey) => [
      { label: 'nothing set', ps: {} },
      { label: 'system on', ps: { feature_flags: { [flagKey]: true } } },
      { label: 'system off', ps: { feature_flags: { [flagKey]: false } } },
      { label: 'override off beats system on', ps: { feature_flags: { [flagKey]: true }, vendor_feature_overrides: { u1: { [flagKey]: false } } } },
      { label: 'override on beats system off', ps: { feature_flags: { [flagKey]: false }, vendor_feature_overrides: { u1: { [flagKey]: true } } } },
    ];
    for (const [id, flagKey] of Object.entries(MODULE_ADMIN_FLAG)) {
      for (const { label, ps } of statesFor(flagKey)) {
        expect(
          isModuleAdminDisabled(id, { vendorId: 'u1', platformSettings: ps }),
          `${id} — ${label}`,
        ).toBe(beIsAdminDisabled(ps, 'u1', id));
      }
    }
  });

  it('core modules can never be admin-disabled, on either side', () => {
    for (const id of ['dashboard', 'orders', 'menu_items', 'settings']) {
      const ps = {
        feature_flags: { [`${id}_enabled`]: false },
        vendor_feature_overrides: { u1: { [`${id}_enabled`]: false } },
      };
      expect(isModuleAdminDisabled(id, { vendorId: 'u1', platformSettings: ps }), id).toBe(false);
      expect(beIsAdminDisabled(ps, 'u1', id), id).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Audit B1–B4: legacy plan-tier vocabulary must collapse to the 3 canonical
// plans, and no admin surface may render a plan name or price absent from the
// plan definition object.
// ---------------------------------------------------------------------------

const PLAN_NAMES = new Set(PLANS.map((p) => p.name));

describe('normalizePackage maps every legacy value to a canonical plan', () => {
  const cases = [
    // canonical
    ['starter', 'starter'], ['standard', 'standard'], ['all_in_one', 'all_in_one'],
    ['allinone', 'all_in_one'], ['all_in_one_package', 'all_in_one'],
    // legacy 5-tier
    ['standard_plus', 'standard'], ['prime', 'standard'], ['plus', 'standard'], ['std+', 'standard'],
    ['prime_plus', 'all_in_one'], ['prime+', 'all_in_one'], ['enterprise', 'all_in_one'], ['ent', 'all_in_one'],
    // absences / junk
    [null, 'starter'], ['', 'starter'], ['unknown', 'starter'], ['pro', 'starter'],
  ];
  for (const [input, expected] of cases) {
    it(`${String(input)} -> ${expected}`, () => {
      expect(normalizePackage(input)).toBe(expected);
    });
  }
});

describe('every rendered plan name traces to the plan definition object', () => {
  // Earlier blocks resolve name-less package fixtures through getPlanCatalog,
  // which replaces the module-level live catalog for the rest of the file.
  // Reset it to the built-in lineup so these assert against real plan names.
  beforeEach(() => { getPlanCatalog(); });

  for (const input of ['starter', 'standard', 'all_in_one', 'allinone', 'standard_plus', 'prime', 'prime_plus', 'enterprise', null, 'garbage']) {
    it(`packageDisplayName(${JSON.stringify(input)}) is a defined plan name`, () => {
      expect(PLAN_NAMES.has(packageDisplayName(input))).toBe(true);
    });
  }

  it('falls back to the base tier own name when no package is active', () => {
    try {
      getPlanCatalog({ packages: [{ key: 'starter', is_active: false }] }); // empty live catalog
      expect(packageDisplayName('garbage')).toBe(PLANS_BY_ID.starter.name);
    } finally {
      getPlanCatalog(); // restore the built-in catalog for the rest of the file
    }
  });
});

describe('admin cannot set subscription_package to a non-canonical value', () => {
  it('accepts the three canonical tier ids', () => {
    for (const id of CANONICAL_PACKAGE_IDS) expect(isValidSubscriptionPackage(id)).toBe(true);
  });
  it('rejects every legacy value and junk', () => {
    for (const bad of ['standard_plus', 'prime', 'prime_plus', 'enterprise', 'allinone', 'all_in_one_package', '', null, 'pro']) {
      expect(isValidSubscriptionPackage(bad)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Audit B (tableside split): qr_tableside (Standard) is distinct from
// tables (All-in-One) and waiter (All-in-One). The customer-facing QR ordering
// flow is never plan-gated.
// ---------------------------------------------------------------------------

describe('tableside module split', () => {
  it('qr_tableside, tables and waiter are distinct modules', () => {
    expect(NAV_ITEMS_BY_ID.qr_tableside).toBeDefined();
    expect(NAV_ITEMS_BY_ID.tables).toBeDefined();
    expect(NAV_ITEMS_BY_ID.waiter).toBeDefined();
    expect(NAV_ITEMS_BY_ID.qr_tableside).not.toBe(NAV_ITEMS_BY_ID.tables);
    expect(NAV_ITEMS_BY_ID.waiter).not.toBe(NAV_ITEMS_BY_ID.tables);
  });

  it('qr_tableside is Standard; tables and waiter are All-in-One', () => {
    expect(NAV_ITEMS_BY_ID.qr_tableside.minPlan).toBe('standard');
    expect(NAV_ITEMS_BY_ID.tables.minPlan).toBe('all_in_one');
    expect(NAV_ITEMS_BY_ID.waiter.minPlan).toBe('all_in_one');
  });

  it('a Standard vendor is admitted to qr_tableside but refused from waiter and tables', () => {
    const std = { id: 'u_std', subscription_package: 'standard' };
    expect(resolveModuleGate('qr_tableside', std, null).status).toBe('entitled');
    expect(resolveModuleGate('waiter', std, null).status).toBe('locked');
    expect(resolveModuleGate('tables', std, null).status).toBe('locked');
  });

  it('an All-in-One vendor is admitted to all three', () => {
    const aio = { id: 'u_aio', subscription_package: 'all_in_one' };
    expect(resolveModuleGate('qr_tableside', aio, null).status).toBe('entitled');
    expect(resolveModuleGate('waiter', aio, null).status).toBe('entitled');
    expect(resolveModuleGate('tables', aio, null).status).toBe('entitled');
  });

  it('a Starter vendor is refused from all three', () => {
    const st = { id: 'u_st', subscription_package: 'starter' };
    expect(resolveModuleGate('qr_tableside', st, null).status).toBe('locked');
    expect(resolveModuleGate('waiter', st, null).status).toBe('locked');
    expect(resolveModuleGate('tables', st, null).status).toBe('locked');
  });

  it('WaiterInterface is gated under waiter, not tables', () => {
    // WaiterInterface is the staff ordering pad -> All-in-One `waiter`, not the
    // customer QR path and not the floor-plan `tables` module.
    expect(NAV_ITEMS_BY_ID.waiter.path).toBe('WaiterInterface');
  });

  it('the customer-facing QR ordering path is not gated by any module', () => {
    // The customer menu is a public route. No gated module's path points at it,
    // so no route guard / plan lookup runs on the customer ordering flow.
    const gatedPaths = allItems.map((i) => i.path);
    expect(gatedPaths).not.toContain('CustomerMenu');
    expect(gatedPaths).not.toContain('WebMenu');
    // qr_tableside's vendor-facing tool is the QR Designer (table QR gen), not
    // the customer menu — the customer flow stays ungated.
    expect(NAV_ITEMS_BY_ID.qr_tableside.path).toBe('QRCodeDesigner');
  });
});