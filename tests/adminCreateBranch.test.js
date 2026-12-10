// ADMIN "CREATE BRANCH" — creating a franchise branch on behalf of any vendor.
//
// Under test through the REAL manageBranch handler:
//   - an admin passing parent_vendor_id creates the branch under THAT vendor,
//     inherits that vendor's config (design/logo/tax/hours), and is not stopped
//     by the yearly-subscription gate or the branch limit (over-limit +
//     warning instead);
//   - a non-admin passing someone else's parent_vendor_id is ignored: the branch
//     is created under themselves and still hits the yearly gate;
//   - vendor self-create is unchanged.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';

let handler;
globalThis.Deno = { serve: (h) => { handler = h; } };
beforeAll(async () => {
  await import('../base44/functions/manageBranch/entry.ts');
});

const ADMIN = { id: 'u_admin', role: 'admin', full_name: 'Platform Admin' };
const V1 = {
  id: 'v1', role: 'user', full_name: 'Owner One', vendor_store_name: 'Store One',
  is_yearly_subscriber: false, vendor_logo_url: 'logo-v1', vendor_phone: '111-1111',
  vendor_currency: 'CAD', vendor_tax: { name: 'HST', percentage: 13 },
  vendor_operating_hours: { mon: '09:00-17:00' },
  vendor_email: 'one@example.com',
};
const V2 = {
  id: 'v2', role: 'user', full_name: 'Owner Two', vendor_store_name: 'Store Two',
  is_yearly_subscriber: true, vendor_currency: 'USD',
};
const PROFILE_V1 = {
  id: 'p_v1', vendor_id: 'v1', vendor_store_name: 'Store One Public',
  // design_config lives only on the profile here, proving the profile fallback.
  design_config: { primary_color: '#123456', layout_variant: 'classic' },
};

const db = () => makeDb({ User: [{ ...ADMIN }, { ...V1 }, { ...V2 }], PublicVendorProfile: [{ ...PROFILE_V1 }], Branch: [] });

const call = async (user, body) => {
  globalThis.__testClient = makeClient(dbRef, user);
  const res = await handler(post(body));
  return { status: res.status, json: await res.json() };
};

let dbRef;
beforeEach(() => {
  dbRef = db();
});

const branchCount = () => dbRef.tables.Branch.length;

describe('admin creates a branch on behalf of a vendor', () => {
  it('creates it under the TARGET vendor and inherits that vendor’s config', async () => {
    const { status, json } = await call(ADMIN, {
      action: 'create',
      parent_vendor_id: 'v1',
      branch_name: 'Downtown Branch',
      branch_location: { address: '1 Main St' },
    });

    expect(status).toBe(200);
    expect(json.success).toBe(true);
    // Not the admin's own id — the vendor's.
    expect(json.branch.parent_vendor_id).toBe('v1');
    // The public profile is authoritative for the display name.
    expect(json.branch.parent_vendor_name).toBe('Store One Public');
    expect(json.branch.branch_logo_url).toBe('logo-v1');
    expect(json.branch.branch_currency).toBe('CAD');
    expect(json.branch.branch_tax).toEqual({ name: 'HST', percentage: 13 });
    expect(json.branch.branch_operating_hours).toEqual({ mon: '09:00-17:00' });
    expect(json.branch.branch_phone).toBe('111-1111');
    // design_config comes from the vendor's public profile when the user row is blank.
    expect(json.branch.design_config).toEqual({ primary_color: '#123456', layout_variant: 'classic' });
    expect(json.warning).toBeUndefined();
  });

  it('bypasses the yearly gate and only WARNS when the vendor is over its branch limit', async () => {
    // Five existing branches: the default limit for a yearly plan.
    dbRef.tables.Branch = Array.from({ length: 5 }, (_, i) => ({
      id: `b${i}`, parent_vendor_id: 'v1', branch_name: `B${i}`, is_active: true,
    }));

    const { status, json } = await call(ADMIN, {
      action: 'create',
      parent_vendor_id: 'v1',
      branch_name: 'Sixth Branch',
    });

    expect(status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.branch.parent_vendor_id).toBe('v1');
    expect(json.warning).toMatch(/over its branch limit/i);
    expect(branchCount()).toBe(6);
  });

  it('returns 404 for an unknown vendor', async () => {
    const { status } = await call(ADMIN, {
      action: 'create',
      parent_vendor_id: 'v_missing',
      branch_name: 'Nowhere',
    });
    expect(status).toBe(404);
    expect(branchCount()).toBe(0);
  });
});

describe('vendor self-create is unchanged', () => {
  it('ignores a non-admin’s parent_vendor_id and still enforces the yearly gate', async () => {
    const { status, json } = await call(V1, {
      action: 'create',
      parent_vendor_id: 'v2', // someone else's id — must be ignored
      branch_name: 'Sneaky Branch',
    });

    expect(status).toBe(403);
    expect(json.error).toMatch(/yearly subscription/i);
    expect(branchCount()).toBe(0);
  });

  it('creates under the caller when they hold a yearly subscription', async () => {
    const { status, json } = await call(V2, {
      action: 'create',
      parent_vendor_id: 'v1', // still ignored for a non-admin
      branch_name: 'Second Location',
    });

    expect(status).toBe(200);
    expect(json.branch.parent_vendor_id).toBe('v2');
    expect(json.branch.parent_vendor_name).toBe('Store Two');
    expect(json.branch.branch_currency).toBe('USD');
    expect(branchCount()).toBe(1);
  });

  it('still refuses a vendor at its own branch limit', async () => {
    dbRef.tables.Branch = Array.from({ length: 5 }, (_, i) => ({
      id: `b${i}`, parent_vendor_id: 'v2', branch_name: `B${i}`, is_active: true,
    }));

    const { status, json } = await call(V2, { action: 'create', branch_name: 'Sixth' });
    expect(status).toBe(403);
    expect(json.error).toMatch(/Branch limit reached/i);
    expect(branchCount()).toBe(5);
  });
});

describe('unclaimed listings as the parent (no User record)', () => {
  it('resolves the parent by its PublicVendorProfile and inherits its config', async () => {
    dbRef.tables.PublicVendorProfile.push({
      id: 'p_unclaimed', vendor_id: 'v_unclaimed', vendor_store_name: 'Ghost Kitchen',
      claim_status: 'unclaimed', is_admin_created: true,
      vendor_phone: '555-0100', vendor_whatsapp: '555-0101', vendor_email: 'ghost@example.com',
      vendor_currency: 'CAD', vendor_tax: { name: 'HST', percentage: 13 },
      vendor_operating_hours: { tue: '10:00-18:00' },
      vendor_delivery_config: { type: 'fixed', fixed_amount: 4 },
      design_config: { primary_color: '#abcdef' },
      vendor_location: { address: '9 Side St', lat: 43.1, lng: -79.2 },
    });

    const { status, json } = await call(ADMIN, {
      action: 'create',
      parent_vendor_id: 'v_unclaimed',
      branch_name: 'Ghost Downtown',
    });

    expect(status).toBe(200);
    expect(json.branch.parent_vendor_id).toBe('v_unclaimed');
    expect(json.branch.parent_vendor_name).toBe('Ghost Kitchen');
    expect(json.branch.design_config).toEqual({ primary_color: '#abcdef' });
    expect(json.branch.branch_phone).toBe('555-0100');
    expect(json.branch.branch_whatsapp).toBe('555-0101');
    expect(json.branch.branch_email).toBe('ghost@example.com');
    expect(json.branch.branch_currency).toBe('CAD');
    expect(json.branch.branch_tax).toEqual({ name: 'HST', percentage: 13 });
    expect(json.branch.branch_operating_hours).toEqual({ tue: '10:00-18:00' });
    expect(json.branch.branch_delivery_config).toEqual({ type: 'fixed', fixed_amount: 4 });
  });
});

describe('import from an existing restaurant', () => {
  const seedSource = () => {
    dbRef.tables.PublicVendorProfile.push({
      id: 'p_src', vendor_id: 'v_src', vendor_store_name: 'Source Diner',
      claim_status: 'unclaimed', is_admin_created: true,
      vendor_phone: '555-0100', vendor_whatsapp: '555-0101', vendor_email: 'src@example.com',
      vendor_logo_url: 'logo-src',
      vendor_location: { address: '9 Side St', lat: 43.1, lng: -79.2 },
    });
    dbRef.tables.MenuItem = [{ id: 'mi1', vendor_id: 'v_src', name: 'Pizza' }];
    dbRef.tables.Category = [{ id: 'c1', vendor_id: 'v_src', name: 'Mains' }];
  };

  it('creates the branch under the chosen parent from the prefilled fields', async () => {
    seedSource();
    const { status, json } = await call(ADMIN, {
      action: 'create',
      parent_vendor_id: 'v1',
      branch_name: 'Source Diner',
      branch_location: { address: '9 Side St', lat: 43.1, lng: -79.2 },
      branch_phone: '555-0100',
      branch_whatsapp: '555-0101',
      branch_email: 'src@example.com',
      branch_logo_url: 'logo-src',
    });

    expect(status).toBe(200);
    expect(json.deleted_source).toBe(false);
    expect(json.branch.parent_vendor_id).toBe('v1');
    expect(json.branch.branch_name).toBe('Source Diner');
    expect(json.branch.branch_location).toEqual({ address: '9 Side St', lat: 43.1, lng: -79.2 });
    expect(json.branch.branch_phone).toBe('555-0100');
    expect(json.branch.branch_email).toBe('src@example.com');
    expect(json.branch.branch_logo_url).toBe('logo-src');
    // The branch serves the PARENT's design, never the source's.
    expect(json.branch.design_config).toEqual({ primary_color: '#123456', layout_variant: 'classic' });
  });

  it('retires an unclaimed source listing and its menu when asked', async () => {
    seedSource();
    const { status, json } = await call(ADMIN, {
      action: 'create',
      parent_vendor_id: 'v1',
      branch_name: 'Source Diner',
      delete_source_vendor_id: 'v_src',
    });

    expect(status).toBe(200);
    expect(json.deleted_source).toBe(true);
    expect(dbRef.tables.PublicVendorProfile.some((p) => p.vendor_id === 'v_src')).toBe(false);
    expect(dbRef.tables.MenuItem).toHaveLength(0);
    expect(dbRef.tables.Category).toHaveLength(0);
    expect(branchCount()).toBe(1);
  });

  it('never deletes a CLAIMED source, and never the parent itself', async () => {
    dbRef.tables.PublicVendorProfile.push({
      id: 'p_v2', vendor_id: 'v2', vendor_store_name: 'Store Two', claim_status: 'claimed',
    });

    const claimed = await call(ADMIN, {
      action: 'create',
      parent_vendor_id: 'v1',
      branch_name: 'From Claimed',
      delete_source_vendor_id: 'v2',
    });
    expect(claimed.status).toBe(200);
    expect(claimed.json.deleted_source).toBe(false);
    expect(dbRef.tables.PublicVendorProfile.some((p) => p.vendor_id === 'v2')).toBe(true);

    // Pointing the cleanup at the parent is ignored too.
    const selfDelete = await call(ADMIN, {
      action: 'create',
      parent_vendor_id: 'v1',
      branch_name: 'Self',
      delete_source_vendor_id: 'v1',
    });
    expect(selfDelete.json.deleted_source).toBe(false);
    expect(dbRef.tables.PublicVendorProfile.some((p) => p.vendor_id === 'v1')).toBe(true);
  });
});