// RESTAURANT GROUPS pool customer-owned data across SEPARATE vendors (each its
// own store, menu and money) — loyalty points, gift cards and customer profiles.
//
// These tests prove, against the REAL modules:
//   - the scope id is the admin group when there is one, else the vendor itself
//     (so an ungrouped store is byte-identical to before);
//   - points earned at member A land on the ONE wallet the customer can spend at
//     member B, and are NOT visible at an ungrouped store C;
//   - a gift card sold at A redeems (and price-checks) at B in the same group,
//     and is refused at C;
//   - the CRM folds A's and B's orders into ONE customer profile per person,
//     re-keying a legacy per-vendor row instead of duplicating it.
import { describe, it, expect } from 'vitest';
import {
  groupScopeId,
  scopeIdForVendor,
  aggregateGroupCustomers,
  groupRoleFrom,
  resolveGroupRole,
  loyaltyWriteDenial,
} from '../base44/shared/restaurantGroup.ts';
import { groupScopeId as clientGroupScopeId } from '../src/lib/restaurantGroup.js';
import { creditOrderPoints } from '../base44/shared/loyaltyEngine.ts';
import { resolveWallet } from '../base44/shared/loyaltyWallet.ts';
import { resolveRedemptionScope, resolveBalanceScope } from '../base44/shared/giftCardAccess.ts';
import { makeDb, makeClient } from './support/fakeBase44.js';

const GROUP = 'grp_pool1';
const A = 'v_a';
const B = 'v_b';
const C = 'v_c';
const PHONE = '15550001';

const program = (vendor_id) => ({
  id: `lp_${vendor_id}`,
  vendor_id,
  is_active: true,
  points_per_currency: 1,
  minimum_order_amount: 0,
  welcome_bonus_points: 0,
  tier_system_enabled: false,
});

const order = (id, vendor_id) => ({
  id,
  vendor_id,
  order_number: id.toUpperCase(),
  customer_name: 'A Customer',
  customer_phone: PHONE,
  items: [],
  total_amount: 10,
});

describe('groupScopeId — the pooling key', () => {
  it('uses the admin group when the store is grouped', () => {
    expect(groupScopeId({ vendor_id: A, group_id: GROUP })).toBe(GROUP);
  });

  it('falls back to the vendor id when standalone, blank or missing', () => {
    expect(groupScopeId({ vendor_id: A, group_id: '' })).toBe(A);
    expect(groupScopeId({ vendor_id: A, group_id: '   ' })).toBe(A);
    expect(groupScopeId({ vendor_id: A })).toBe(A);
    expect(groupScopeId(null)).toBe('');
  });

  it('the client mirror agrees with the server helper on every case', () => {
    const cases = [
      { vendor_id: A, group_id: GROUP },
      { vendor_id: A, group_id: '' },
      { vendor_id: A, group_id: '  ' },
      { vendor_id: A },
      {},
      null,
    ];
    for (const profile of cases) {
      expect(clientGroupScopeId(profile)).toBe(groupScopeId(profile));
    }
  });
});

describe('scopeIdForVendor — resolved from the store profile, never the caller', () => {
  it('returns the group for a member and the vendor itself when standalone', async () => {
    const db = makeDb({
      PublicVendorProfile: [
        { vendor_id: A, group_id: GROUP },
        { vendor_id: B, group_id: GROUP },
        { vendor_id: C, group_id: '' },
      ],
    });
    const client = makeClient(db);

    expect(await scopeIdForVendor(client, A)).toBe(GROUP);
    expect(await scopeIdForVendor(client, C)).toBe(C);
    // A vendor with no profile row is treated as standalone (unchanged).
    expect(await scopeIdForVendor(client, 'v_unknown')).toBe('v_unknown');
    expect(await scopeIdForVendor(client, '')).toBe('');
  });
});

describe('loyalty pooling', () => {
  const seed = () => makeDb({
    PublicVendorProfile: [
      { vendor_id: A, vendor_store_name: 'A', group_id: GROUP },
      { vendor_id: B, vendor_store_name: 'B', group_id: GROUP },
      { vendor_id: C, vendor_store_name: 'C', group_id: '' },
    ],
    LoyaltyProgram: [program(GROUP), program(C)],
    Order: [order('ord-a1', A), order('ord-b1', B), order('ord-c1', C)],
    CustomerLoyalty: [],
    LoyaltyTransaction: [],
  });

  const credit = (client, vendor_id, order_id, subtotal) => creditOrderPoints(client, {
    vendor_id,
    customer_phone: PHONE,
    subtotal,
    order_id,
    order_number: order_id.toUpperCase(),
  });

  it('points earned at A are spendable at B — one wallet, one ledger', async () => {
    const db = seed();
    const client = makeClient(db);

    const first = await credit(client, A, 'ord-a1', 30);
    expect(first.earned).toBe(30);

    // The wallet lives under the GROUP, not the member that earned it.
    const wallets = db.tables.CustomerLoyalty;
    expect(wallets).toHaveLength(1);
    expect(wallets[0].vendor_id).toBe(GROUP);
    expect(wallets[0].total_points).toBe(30);

    // Spending balance resolved at B is A's points…
    const atB = await resolveWallet(client, { vendor_id: GROUP, phone: PHONE, reason: 'test' });
    expect(atB.wallet?.total_points).toBe(30);

    // …and B's own order credits the SAME wallet, not a second one.
    const second = await credit(client, B, 'ord-b1', 20);
    expect(second.earned).toBe(20);
    expect(db.tables.CustomerLoyalty).toHaveLength(1);
    expect(db.tables.CustomerLoyalty[0].total_points).toBe(50);
    expect(db.tables.CustomerLoyalty[0].total_orders).toBe(2);

    // Both ledger rows sit on the pool.
    expect(db.tables.LoyaltyTransaction.map((t) => t.vendor_id)).toEqual([GROUP, GROUP]);
  });

  it('an ungrouped store pools nothing — its own wallet only', async () => {
    const db = seed();
    const client = makeClient(db);

    await credit(client, A, 'ord-a1', 30);
    await credit(client, C, 'ord-c1', 10);

    const wallets = db.tables.CustomerLoyalty;
    expect(wallets).toHaveLength(2);
    const groupWallet = wallets.find((w) => w.vendor_id === GROUP);
    const soloWallet = wallets.find((w) => w.vendor_id === C);
    expect(groupWallet.total_points).toBe(30);
    expect(soloWallet.total_points).toBe(10);

    // C cannot see the group's points for this phone.
    const atC = await resolveWallet(client, { vendor_id: C, phone: PHONE, reason: 'test' });
    expect(atC.wallet?.vendor_id).toBe(C);
    expect(atC.wallet?.total_points).toBe(10);
  });

  it('a vendor with no group_id behaves exactly as before (scope = its own id)', async () => {
    const db = seed();
    const client = makeClient(db);
    await credit(client, C, 'ord-c1', 10);
    expect(db.tables.CustomerLoyalty[0].vendor_id).toBe(C);
  });
});

describe('gift card pooling', () => {
  const card = { vendor_id: A, vendor_name: 'Pizza Palace', is_multi_branch: false };

  it('a card sold at A redeems at B in the same group', () => {
    const res = resolveRedemptionScope(card, { id: B, store_name: 'B', group_id: GROUP }, GROUP);
    expect(res.allowed).toBe(true);
  });

  it('the same card can be price-checked at B in the same group', () => {
    expect(resolveBalanceScope(card, { id: B, group_id: GROUP }, GROUP).in_scope).toBe(true);
  });

  it('it is refused at an ungrouped store C', () => {
    const res = resolveRedemptionScope(card, { id: C, store_name: 'C', group_id: '' }, GROUP);
    expect(res.allowed).toBe(false);
    expect(res.status).toBe(403);
    expect(resolveBalanceScope(card, { id: C, group_id: '' }, GROUP).in_scope).toBe(false);
  });

  it('it is refused at a store in a DIFFERENT group', () => {
    expect(resolveRedemptionScope(card, { id: B, group_id: 'grp_other' }, GROUP).allowed).toBe(false);
    expect(resolveBalanceScope(card, { id: B, group_id: 'grp_other' }, GROUP).in_scope).toBe(false);
  });

  it('with no group resolved (dormant) it stays vendor-only', () => {
    expect(resolveRedemptionScope(card, { id: B, group_id: GROUP }).allowed).toBe(false);
    expect(resolveBalanceScope(card, { id: B, group_id: GROUP }).in_scope).toBe(false);
  });
});

describe('customer CRM pooling', () => {
  const orders = [
    // A's order — newest first, as the query returns them.
    { customer_phone: PHONE, customer_name: 'Ann', customer_email: 'ann@example.com', total_amount: 15, created_date: '2026-02-02T10:00:00.000Z' },
    { customer_phone: PHONE, customer_name: 'Ann', total_amount: 10, created_date: '2026-02-01T10:00:00.000Z' },
    // B's order for the same person.
    { customer_phone: PHONE, customer_name: 'Ann', total_amount: 5, created_date: '2026-01-30T10:00:00.000Z' },
  ];

  it('folds A and B into ONE profile per person, keyed by the group', () => {
    const { upserts } = aggregateGroupCustomers({ orders, existing: [], scope_id: GROUP });
    expect(upserts).toHaveLength(1);
    const payload = upserts[0].payload;
    expect(payload.vendor_id).toBe(GROUP);
    expect(payload.total_orders).toBe(3);
    expect(payload.total_spent).toBe(30);
    expect(payload.average_order_value).toBe(10);
    expect(payload.first_order_date).toBe('2026-01-30T10:00:00.000Z');
    expect(payload.last_order_date).toBe('2026-02-02T10:00:00.000Z');
  });

  it('re-keys a legacy per-vendor profile instead of duplicating it', () => {
    const existing = [
      { id: 'cust-legacy', vendor_id: A, customer_phone: PHONE, notes: 'VIP', tags: ['regular'] },
    ];
    const { upserts } = aggregateGroupCustomers({ orders, existing, scope_id: GROUP });
    expect(upserts).toHaveLength(1);
    expect(upserts[0].id).toBe('cust-legacy'); // updated in place…
    expect(upserts[0].payload.vendor_id).toBe(GROUP); // …and re-keyed to the pool
    expect(upserts[0].payload.notes).toBe('VIP');
    expect(upserts[0].payload.tags).toEqual(['regular']);
  });

  it('a scope-keyed row wins over a legacy row for the same person', () => {
    const existing = [
      { id: 'cust-legacy', vendor_id: A, customer_phone: PHONE, notes: 'old' },
      { id: 'cust-pool', vendor_id: GROUP, customer_phone: PHONE, notes: 'pooled' },
    ];
    const { upserts } = aggregateGroupCustomers({ orders, existing, scope_id: GROUP });
    expect(upserts).toHaveLength(1);
    expect(upserts[0].id).toBe('cust-pool');
    expect(upserts[0].payload.notes).toBe('pooled');
  });

  it('keeps customers with no recent order in the list', () => {
    const existing = [{ id: 'cust-old', vendor_id: A, customer_phone: '15559999', notes: 'walk-in' }];
    const { upserts, untouched } = aggregateGroupCustomers({ orders, existing, scope_id: GROUP });
    expect(upserts).toHaveLength(1);
    expect(untouched.map((r) => r.id)).toEqual(['cust-old']);
  });

  it('a standalone vendor keeps writing its own vendor id (no regression)', () => {
    const { upserts } = aggregateGroupCustomers({ orders, existing: [], scope_id: A });
    expect(upserts[0].payload.vendor_id).toBe(A);
  });
});

// The shared program + reward catalog belong to the WHOLE group, but only its
// primary store configures them. That is what these tests pin down: one scope for
// everyone, and a write refused for every member except the primary.
describe('group roles — who may change the shared program', () => {
  // Created by the current build: the group id IS the primary's own vendor id.
  const members = () => [
    { id: 'p_a', vendor_id: A, vendor_store_name: 'Alpha', group_id: A, created_date: '2026-01-01' },
    { id: 'p_b', vendor_id: B, vendor_store_name: 'Bravo', group_id: A, created_date: '2026-01-02' },
  ];

  it('the store whose own id IS the group id is the primary and may edit', () => {
    const role = groupRoleFrom(members()[0], members());
    expect(role.scope_id).toBe(A);
    expect(role.is_grouped).toBe(true);
    expect(role.is_primary).toBe(true);
    expect(loyaltyWriteDenial(role)).toBeNull();
  });

  it('a non-primary member reads the same scope but is refused writes (403)', () => {
    const role = groupRoleFrom(members()[1], members());
    // Same scope => the same program, catalog and members as the primary.
    expect(role.scope_id).toBe(A);
    expect(role.is_primary).toBe(false);
    expect(role.primary_name).toBe('Alpha');
    expect(loyaltyWriteDenial(role)).toContain('Managed by your restaurant group (Alpha)');
  });

  it('a standalone store owns its own program outright (no regression)', () => {
    const role = groupRoleFrom({ vendor_id: C, vendor_store_name: 'Charlie', group_id: '' }, []);
    expect(role.scope_id).toBe(C);
    expect(role.is_grouped).toBe(false);
    expect(role.is_primary).toBe(true);
    expect(loyaltyWriteDenial(role)).toBeNull();
  });

  it('a group whose id matches no member has NO primary — every member is read-only', () => {
    // Deliberately not "elect the oldest": the rule is never bent to guess an
    // owner, so a group id that matches no member leaves the config to an admin.
    const orphaned = [
      { vendor_id: B, vendor_store_name: 'Bravo', group_id: GROUP, created_date: '2026-02-02' },
      { vendor_id: A, vendor_store_name: 'Alpha', group_id: GROUP, created_date: '2026-02-01' },
    ];
    const roleA = groupRoleFrom(orphaned[1], orphaned);
    const roleB = groupRoleFrom(orphaned[0], orphaned);

    expect(roleA.scope_id).toBe(GROUP);
    expect(roleB.scope_id).toBe(GROUP);
    expect(roleA.is_primary).toBe(false);
    expect(roleB.is_primary).toBe(false);
    expect(loyaltyWriteDenial(roleA)).not.toBeNull();
    expect(loyaltyWriteDenial(roleB)).not.toBeNull();
  });

  it('roles are resolved from the store profiles, never from the caller', async () => {
    const client = makeClient(makeDb({ PublicVendorProfile: members() }));

    const asB = await resolveGroupRole(client, B);
    expect(asB.scope_id).toBe(A);
    expect(asB.is_primary).toBe(false);

    const asA = await resolveGroupRole(client, A);
    expect(asA.scope_id).toBe(A);
    expect(asA.is_primary).toBe(true);
  });

  it('a vendor with no profile row is standalone (unchanged)', async () => {
    const client = makeClient(makeDb({ PublicVendorProfile: [] }));
    const role = await resolveGroupRole(client, 'v_unknown');
    expect(role.scope_id).toBe('v_unknown');
    expect(role.is_primary).toBe(true);
    expect(loyaltyWriteDenial(role)).toBeNull();
  });
});