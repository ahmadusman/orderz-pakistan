// CLONED STORE FAMILIES — lineage at clone time + optional loyalty sharing.
//
// Under test through the REAL handlers:
//   - cloneVendor records cloned_from_vendor_id + store_family_id on the clone
//     and tags the SOURCE with its own family id the first time it is cloned;
//   - a clone of a clone joins the SAME family (family id = the original store);
//   - grouping is display-only: no Branch rows, each store keeps its own menu;
//   - "Share loyalty & gift cards" is the existing manageRestaurantGroup create,
//     given the family's members with the main store first (so it is primary).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import { buildStoreFamilies, familyVendorIds, familySharesLoyalty } from '../src/lib/storeFamilies.js';

let cloneHandler;
let groupHandler;

beforeAll(async () => {
  // Both handlers are default exports (no Deno.serve wrapper).
  cloneHandler = (await import('../base44/functions/cloneVendor/entry.ts')).default;
  groupHandler = (await import('../base44/functions/manageRestaurantGroup/entry.ts')).default;
});

const ADMIN = { id: 'u_admin', role: 'admin', full_name: 'Platform Admin' };

const SOURCE = {
  id: 'p_a',
  vendor_id: 'A',
  vendor_store_name: 'Pizza Palace',
  vendor_slug: 'pizza-palace',
  claim_status: 'claimed',
  design_config: { primary_color: '#111111' },
  vendor_location: { address: '1 Main St' },
};

const seed = () =>
  makeDb({
    User: [{ ...ADMIN }],
    PublicVendorProfile: [{ ...SOURCE }],
    Category: [{ id: 'c1', vendor_id: 'A', name: 'Mains', sort_order: 1 }],
    MenuItem: [{ id: 'm1', vendor_id: 'A', name: 'Margherita', category_id: 'c1', base_price: 10 }],
    Branch: [],
  });

let dbRef;
beforeEach(() => {
  dbRef = seed();
});

const run = async (handler, body) => {
  globalThis.__testClient = makeClient(dbRef, ADMIN);
  const res = await handler(post(body));
  return { status: res.status, json: await res.json() };
};

const callClone = (body) => run(cloneHandler, body);
const callGroup = (body) => run(groupHandler, body);

const profileOf = (vendorId) => dbRef.tables.PublicVendorProfile.find((p) => p.vendor_id === vendorId);

const cloneStore = async (sourceVendorId, name) => {
  const { status, json } = await callClone({ source_vendor_id: sourceVendorId, new_name: name });
  expect(status).toBe(200);
  expect(json.success).toBe(true);
  return json;
};

describe('cloneVendor records store lineage', () => {
  it('tags the clone AND the source with one family id (the source vendor id)', async () => {
    const clone = await cloneStore('A', 'Pizza Palace Downtown');

    const cloneProfile = profileOf(clone.vendor_id);
    expect(cloneProfile.cloned_from_vendor_id).toBe('A');
    expect(cloneProfile.store_family_id).toBe('A');

    // The source joins its own family the first time it is cloned.
    expect(profileOf('A').store_family_id).toBe('A');
  });

  it('puts a clone of a clone in the SAME family, not a new one', async () => {
    const first = await cloneStore('A', 'Pizza Palace Downtown');
    const second = await cloneStore(first.vendor_id, 'Pizza Palace Airport');

    expect(profileOf(first.vendor_id).store_family_id).toBe('A');
    expect(profileOf(second.vendor_id).store_family_id).toBe('A');
    // Lineage still points at the store it was actually cloned from.
    expect(profileOf(second.vendor_id).cloned_from_vendor_id).toBe(first.vendor_id);
  });

  it('creates NO Branch rows and keeps every menu separate', async () => {
    const clone = await cloneStore('A', 'Pizza Palace Downtown');

    expect(dbRef.tables.Branch).toHaveLength(0);

    const sourceItems = dbRef.tables.MenuItem.filter((i) => i.vendor_id === 'A');
    const cloneItems = dbRef.tables.MenuItem.filter((i) => i.vendor_id === clone.vendor_id);
    expect(sourceItems).toHaveLength(1);
    expect(cloneItems).toHaveLength(1);
    // Copied into the clone's own menu — a different record, not a shared one.
    expect(cloneItems[0].id).not.toBe(sourceItems[0].id);
    expect(cloneItems[0].name).toBe('Margherita');
  });
});

describe('Branch Management grouping', () => {
  it('shows the source as main with its clones nested under it', async () => {
    const clone = await cloneStore('A', 'Pizza Palace Downtown');

    const families = buildStoreFamilies(dbRef.tables.PublicVendorProfile);
    expect(families).toHaveLength(1);
    expect(families[0].family_id).toBe('A');
    expect(families[0].main.vendor_id).toBe('A');
    expect(families[0].main.vendor_store_name).toBe('Pizza Palace');
    expect(families[0].clones.map((c) => c.vendor_id)).toEqual([clone.vendor_id]);
  });

  it('ignores stores that belong to no family', async () => {
    await cloneStore('A', 'Pizza Palace Downtown');
    dbRef.tables.PublicVendorProfile.push({
      id: 'p_solo', vendor_id: 'SOLO', vendor_store_name: 'Solo Diner', claim_status: 'claimed',
    });

    const families = buildStoreFamilies(dbRef.tables.PublicVendorProfile);
    expect(families).toHaveLength(1);
    expect(families[0].members.some((m) => m.vendor_id === 'SOLO')).toBe(false);
  });
});

describe('one-click loyalty sharing across a family', () => {
  it('assigns ONE group_id to every member, main store first, and still no Branch rows', async () => {
    const clone = await cloneStore('A', 'Pizza Palace Downtown');
    const family = buildStoreFamilies(dbRef.tables.PublicVendorProfile)[0];

    const ids = familyVendorIds(family);
    expect(ids).toEqual(['A', clone.vendor_id]);

    const { status, json } = await callGroup({ action: 'create', vendor_ids: ids });
    expect(status).toBe(200);
    expect(json.ok).toBe(true);
    // The main store's own id is the group id, so it is the group's primary.
    expect(json.group_id).toBe('A');
    expect(json.primary_vendor_id).toBe('A');

    expect(profileOf('A').group_id).toBe('A');
    expect(profileOf(clone.vendor_id).group_id).toBe('A');
    expect(familySharesLoyalty(buildStoreFamilies(dbRef.tables.PublicVendorProfile)[0])).toBe(true);

    // Pooling loyalty never merges stores: no Branch rows, menus untouched.
    expect(dbRef.tables.Branch).toHaveLength(0);
    expect(dbRef.tables.MenuItem.filter((i) => i.vendor_id === clone.vendor_id)).toHaveLength(1);
    expect(dbRef.tables.MenuItem.filter((i) => i.vendor_id === 'A')).toHaveLength(1);
  });

  it('reports a family of one as not shared', async () => {
    await cloneStore('A', 'Pizza Palace Downtown');
    const families = buildStoreFamilies(dbRef.tables.PublicVendorProfile);
    expect(familySharesLoyalty(families[0])).toBe(false);
  });
});