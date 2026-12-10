// CLOSED-STORE DELIVERY GATE — the server must refuse a delivery order while the
// selling store is closed (outside vendor_operating_hours in its own timezone) or
// paused (orders_paused_until in the future).
//
// Before this gate existed, computeOrderTotals checked only each item's
// `available` flag, which is true for any item with no schedule even when the
// store is shut, so a customer could place a delivery order to a closed store.
//
// The gate is createOrder's own guard (base44/shared/storeOpen.ts, called before
// any Order row is written). `pickup` behaviour is deliberately untouched.
//
// Falsification: delete the `if (!isDelivery) …` early return's counterpart — i.e.
// make evaluateStoreGate skip the delivery closure check — and the closed/paused
// cases below turn green-when-they-should-be-red, i.e. the suite fails.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { evaluateStoreGate, storeClosedAt, DELIVERY_CLOSED_MESSAGE } from '../base44/shared/storeOpen.ts';

const HERE = dirname(fileURLToPath(import.meta.url));

// A Wednesday, 19:00 UTC — used as "now" throughout.
const NOW = new Date('2026-11-25T19:00:00Z').getTime();
const HOUR = 60 * 60 * 1000;

// Mon–Sun 09:00–17:00 UTC: closed at 19:00, open at 12:00.
const OPEN_9_TO_5 = {
  sunday: { open: '09:00', close: '17:00' },
  monday: { open: '09:00', close: '17:00' },
  tuesday: { open: '09:00', close: '17:00' },
  wednesday: { open: '09:00', close: '17:00' },
  thursday: { open: '09:00', close: '17:00' },
  friday: { open: '09:00', close: '17:00' },
  saturday: { open: '09:00', close: '17:00' },
};

function storeProfile(overrides = {}) {
  return {
    vendor_id: 'v_standalone',
    vendor_timezone: 'UTC',
    vendor_operating_hours: OPEN_9_TO_5,
    orders_paused_until: null,
    scheduled_orders_enabled: true,
    scheduled_orders_min_lead_time: 30,
    scheduled_orders_max_days_ahead: 7,
    ...overrides,
  };
}

// The branch case: a sibling store is its own PublicVendorProfile (linked
// branches are separate vendor_ids), so the gate must judge THAT profile.
const BRANCH_PROFILE = storeProfile({
  vendor_id: 'v_branch_closed',
  vendor_slug: 'clifton-branch',
  // Closes at 15:00 UTC — shut at 19:00 while the "HQ" profile above is also
  // shut; the open HQ case below proves branch hours are what is read.
  vendor_operating_hours: {
    ...OPEN_9_TO_5,
    wednesday: { open: '09:00', close: '15:00' },
  },
});
const HQ_PROFILE_OPEN_LATE = storeProfile({
  vendor_id: 'v_hq',
  vendor_operating_hours: {
    ...OPEN_9_TO_5,
    wednesday: { open: '09:00', close: '23:00' },
  },
});

const gate = (profile, extra = {}) =>
  evaluateStoreGate({ profile, deliveryType: 'delivery', nowMs: NOW, ...extra });

describe('storeClosedAt', () => {
  it('is closed outside opening hours and open inside them', () => {
    expect(storeClosedAt(storeProfile(), NOW)).toBe('hours');
    expect(storeClosedAt(storeProfile(), new Date('2026-11-25T12:00:00Z').getTime())).toBeNull();
  });

  it('is paused while orders_paused_until is in the future', () => {
    const paused = storeProfile({ orders_paused_until: new Date(NOW + 2 * HOUR).toISOString() });
    expect(storeClosedAt(paused, NOW)).toBe('paused');
  });

  it('is not paused once the pause has expired', () => {
    const expired = storeProfile({
      orders_paused_until: new Date(NOW - HOUR).toISOString(),
      vendor_operating_hours: { ...OPEN_9_TO_5, wednesday: { open: '09:00', close: '23:00' } },
    });
    expect(storeClosedAt(expired, NOW)).toBeNull();
  });

  it('treats unset/empty hours as CLOSED, never as always-open', () => {
    expect(storeClosedAt(storeProfile({ vendor_operating_hours: {} }), NOW)).toBe('hours');
    expect(storeClosedAt(storeProfile({ vendor_operating_hours: null }), NOW)).toBe('hours');
  });
});

describe('delivery is refused while closed (standalone store)', () => {
  it('rejects a delivery order outside opening hours', () => {
    const res = gate(storeProfile());
    expect(res.ok).toBe(false);
    expect(res.status).toBe(400);
    expect(res.error).toBe(DELIVERY_CLOSED_MESSAGE);
  });

  it('rejects a delivery order with orders_paused_until in the future', () => {
    const res = gate(storeProfile({
      orders_paused_until: new Date(NOW + 3 * HOUR).toISOString(),
      // store is otherwise OPEN — the pause alone must block delivery
      vendor_operating_hours: { ...OPEN_9_TO_5, wednesday: { open: '09:00', close: '23:00' } },
    }));
    expect(res.ok).toBe(false);
    expect(res.status).toBe(400);
    expect(res.error).toMatch(/paused/i);
  });

  it('rejects a delivery order when no hours are configured at all', () => {
    expect(gate(storeProfile({ vendor_operating_hours: {} })).ok).toBe(false);
  });

  it('accepts a delivery order while the store is genuinely open', () => {
    const res = evaluateStoreGate({
      profile: storeProfile({ vendor_operating_hours: { ...OPEN_9_TO_5, wednesday: { open: '09:00', close: '23:00' } } }),
      deliveryType: 'delivery',
      nowMs: NOW,
    });
    expect(res.ok).toBe(true);
    expect(res.error).toBeUndefined();
  });
});

describe('branch context — the SELLING store is judged, not its parent', () => {
  it('rejects delivery to a branch that is closed, even though the HQ profile is open', () => {
    expect(gate(HQ_PROFILE_OPEN_LATE).ok).toBe(true);   // HQ open at 19:00…
    const branch = gate(BRANCH_PROFILE);                 // …branch shut at 15:00
    expect(branch.ok).toBe(false);
    expect(branch.status).toBe(400);
    expect(branch.error).toBe(DELIVERY_CLOSED_MESSAGE);
  });

  it('rejects delivery to a PAUSED branch while the HQ is open and unpaused', () => {
    const pausedBranch = { ...BRANCH_PROFILE, orders_paused_until: new Date(NOW + HOUR).toISOString() };
    expect(gate(HQ_PROFILE_OPEN_LATE).ok).toBe(true);
    expect(gate(pausedBranch).ok).toBe(false);
    expect(gate(pausedBranch).error).toMatch(/paused/i);
  });

  it('judges the branch in its OWN timezone', () => {
    // 19:00 UTC is 14:00 in New York — inside 09:00–17:00 there, closed in UTC.
    const nyBranch = storeProfile({
      vendor_timezone: 'America/New_York',
      vendor_operating_hours: { ...OPEN_9_TO_5, wednesday: { open: '09:00', close: '17:00' } },
    });
    expect(gate(nyBranch).ok).toBe(true);
    expect(gate(storeProfile()).ok).toBe(false);
  });
});

describe('pickup is not conflated with delivery', () => {
  it('leaves pickup on its existing item-level rules while the store is closed', () => {
    const closed = storeProfile();
    expect(gate(closed, { deliveryType: 'pickup' }).ok).toBe(true);
    expect(gate(closed, { deliveryType: 'dine_in' }).ok).toBe(true);
    expect(gate(closed, { deliveryType: 'delivery' }).ok).toBe(false);
  });

  it('recognises an explicit order_type of delivery even without delivery_type', () => {
    const res = evaluateStoreGate({
      profile: storeProfile(),
      deliveryType: 'pickup',
      orderType: 'delivery',
      nowMs: NOW,
    });
    expect(res.ok).toBe(false);
  });
});

describe('scheduled orders cannot bypass closure', () => {
  const tomorrowNoon = new Date('2026-11-26T12:00:00Z').toISOString();

  it('rejects a scheduled time in the past', () => {
    const res = gate(storeProfile(), { scheduledForMsRaw: new Date(NOW - HOUR).toISOString() });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(400);
    expect(res.error).toMatch(/passed|future/i);
  });

  it('rejects a scheduled time inside the minimum lead time', () => {
    const res = gate(storeProfile(), { scheduledForMsRaw: new Date(NOW + 5 * 60 * 1000).toISOString() });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/notice/i);
  });

  it('rejects a scheduled time when the vendor has scheduled orders disabled', () => {
    const res = gate(storeProfile({ scheduled_orders_enabled: false }), { scheduledForMsRaw: tomorrowNoon });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not accepting scheduled/i);
  });

  it('rejects a scheduled time that falls OUTSIDE an open window', () => {
    // 22:00 UTC tomorrow — outside 09:00–17:00.
    const res = gate(storeProfile(), { scheduledForMsRaw: new Date('2026-11-26T22:00:00Z').toISOString() });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/closed at the selected time/i);
  });

  it('rejects an unparseable scheduled time', () => {
    expect(gate(storeProfile(), { scheduledForMsRaw: 'not-a-date' }).ok).toBe(false);
  });

  it('allows a genuine advance delivery order for a future OPEN slot', () => {
    const res = gate(storeProfile(), { scheduledForMsRaw: tomorrowNoon });
    expect(res.ok).toBe(true);
    expect(res.scheduled_for_ms).toBe(new Date(tomorrowNoon).getTime());
  });

  it('still judges a scheduled delivery at the scheduled instant, not now', () => {
    // store closed NOW, but the chosen slot is inside tomorrow's open window
    expect(gate(storeProfile(), { scheduledForMsRaw: tomorrowNoon }).ok).toBe(true);
    // same store, slot at a closed hour
    expect(gate(storeProfile(), { scheduledForMsRaw: new Date('2026-11-26T18:00:00Z').toISOString() }).ok)
      .toBe(false);
  });
});

describe('createOrder wires the gate BEFORE any Order row exists', () => {
  const src = readFileSync(join(HERE, '../base44/functions/createOrder/entry.ts'), 'utf8');

  it('imports and calls evaluateStoreGate', () => {
    expect(src).toMatch(/from '\.\.\/\.\.\/shared\/storeOpen\.ts'/);
    expect(src).toMatch(/evaluateStoreGate\(/);
    expect(src).toMatch(/if \(!gate\.ok\)/);
  });

  it('returns 400 from the gate ahead of Order.create', () => {
    const gateAt = src.indexOf('evaluateStoreGate({');
    const createAt = src.indexOf('.entities.Order.create(');
    expect(gateAt).toBeGreaterThan(-1);
    expect(createAt).toBeGreaterThan(-1);
    expect(gateAt).toBeLessThan(createAt);
  });

  it('derives a customer order\'s scheduled state from the validated timestamp', () => {
    // is_scheduled must not be the sole source of truth on the customer path.
    expect(src).toMatch(/placedScheduledForMs/);
    expect(src).not.toMatch(/const scheduled = is_scheduled && scheduled_for;/);
  });
});