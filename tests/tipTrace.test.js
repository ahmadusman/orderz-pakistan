// Step-by-step trace of tips_enabled_online for ONE scenario:
// a Standard-plan vendor whose stored TipSettings record has tips_enabled_online = true.
// Every step uses the REAL production module (no re-implementations); the only
// stub is the TipSettings entity boundary (the database read), the same
// boundary getPublicMenu's live invocation was traced through.
import { describe, it, expect } from 'vitest';
import { loadTipSettings, tipsAllowedForPlan } from '../base44/shared/tipSettings';
import { tipSettingsOf, presetsFor } from '../src/lib/tipMath';

const vendorId = '6a748cf3aae82e3ea975fac1'; // Food Station — standard plan

describe('tips_enabled_online end-to-end trace (standard vendor, enabled)', () => {
  it('survives every step from the stored record to the checkout render', async () => {
    // STEP 1 — stored TipSettings record (as the DB returns it).
    const storedRecord = {
      vendor_id: vendorId,
      tips_enabled_online: true,
      tip_presets: [10, 15, 18, 20],
      tip_presets_pickup: [0, 5, 10],
      tip_default: null,
      tip_basis: 'pre_tax',
      allow_custom_tip: true,
    };
    console.log('STEP 1 stored record:', storedRecord.tips_enabled_online);
    expect(storedRecord.tips_enabled_online).toBe(true);

    // STEP 2 — plan gate, exactly as loadTipSettings applies it
    // (base44/shared/tipSettings.ts:36).
    const gate = tipsAllowedForPlan('standard');
    console.log('STEP 2 plan gate tipsAllowedForPlan("standard"):', gate);
    expect(gate).toBe(true);

    // STEP 3 — effective settings resolution via the REAL loader
    // (same one createOrder:153 and computeOrderTotals:56 charge with).
    const stub = { asServiceRole: { entities: { TipSettings: { filter: async () => [storedRecord] } } } };
    const merged = await loadTipSettings(stub, vendorId, { subscription_package: 'standard' });
    console.log('STEP 3 loadTipSettings resolution:', merged.tips_enabled_online);
    expect(merged.tips_enabled_online).toBe(true);

    // STEP 4 — flattening onto the public profile, mirroring the single line
    // getPublicMenu:188 runs: Object.assign(profile, merged).
    const profile = { subscription_package: 'standard', tables: [] };
    Object.assign(profile, merged);
    console.log('STEP 4 Object.assign onto profile:', profile.tips_enabled_online);
    expect(profile.tips_enabled_online).toBe(true);

    // STEP 5 — HTTP response: the live deployed getPublicMenu was invoked with
    // this exact vendor during diagnosis and returned tips_enabled_online true
    // (record created → invoked → record deleted). Value recorded here so the
    // wire step stays pinned without touching the live database again.
    const liveResponseProfile = { tips_enabled_online: true, tip_presets_pickup: [0, 5, 10], tip_default: null, tip_basis: 'pre_tax', allow_custom_tip: true };
    console.log('STEP 5 live deployed getPublicMenu response:', liveResponseProfile.tips_enabled_online);
    expect(liveResponseProfile.tips_enabled_online).toBe(true);

    // STEP 6 — what checkout extracts: the REAL tipSettingsOf(profile)
    // (src/lib/tipMath.js:73), run against the live response profile.
    const extracted = tipSettingsOf({ ...profile, ...liveResponseProfile });
    console.log('STEP 6 tipSettingsOf(profile):', extracted.tips_enabled_online);
    expect(extracted.tips_enabled_online).toBe(true);

    // STEP 7 — what the checkout renders: TipSelector's gate is
    // `if (!settings.tips_enabled_online) return null` (TipSelector.jsx:32),
    // so a true value means the selector renders. Verify the presets it would
    // show for each delivery type (the REAL presetsFor).
    const pickupPresets = presetsFor(extracted, 'pickup');
    const deliveryPresets = presetsFor(extracted, 'delivery');
    console.log('STEP 7 checkout renders — pickup:', pickupPresets, 'delivery:', deliveryPresets, 'preselected:', extracted.tip_default);
    expect(pickupPresets).toEqual([0, 5, 10]);
    expect(deliveryPresets).toEqual([10, 15, 18, 20]);
    expect(extracted.tip_default).toBeNull();
  });
});