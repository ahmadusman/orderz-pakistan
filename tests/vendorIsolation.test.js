import { describe, it, expect } from 'vitest';
import { vendorScope } from '@/lib/vendorScope';

// A mocked entity store that mirrors the vendor RLS rule:
//   read: record.vendor_id === sessionUser.id OR sessionUser.role === 'admin'
// An admin session therefore sees EVERY vendor's records when NO explicit
// vendor_id is passed — which is exactly the cross-vendor leak we guard
// against with vendorScope().
function makeStore(records, sessionUser) {
  return {
    filter(filterObj = {}) {
      const rls = (r) => r.vendor_id === sessionUser.id || sessionUser.role === 'admin';
      const match = (val, field) => {
        if (val === undefined || val === null) return true;
        if (val && typeof val === 'object' && Array.isArray(val.$in)) return val.$in.includes(field);
        return field === val;
      };
      return records.filter((r) => {
        if (!rls(r)) return false;
        return Object.entries(filterObj).every(([k, v]) => match(v, r[k]));
      });
    },
    create(payload) {
      if (!payload.vendor_id) throw new Error('vendor_id required');
      return { id: 'rec_' + Math.random().toString(36).slice(2), ...payload };
    },
  };
}

describe('vendor isolation under an admin session', () => {
  const admin = { id: 'admin0', role: 'admin' };
  const records = [
    { id: 'o1', vendor_id: 'vendorA', status: 'pending' },
    { id: 'o2', vendor_id: 'vendorA', status: 'confirmed' },
    { id: 'o3', vendor_id: 'vendorB', status: 'pending' },
  ];

  it('a query with NO explicit vendor_id leaks every vendor (the risk)', () => {
    const store = makeStore(records, admin);
    expect(store.filter({}).map((r) => r.vendor_id)).toEqual(['vendorA', 'vendorA', 'vendorB']);
  });

  it('a query scoped with vendorScope(vendorA) returns only vendor A — not B', () => {
    const store = makeStore(records, admin);
    const result = store.filter(vendorScope('vendorA'));
    expect(result.map((r) => r.id)).toEqual(['o1', 'o2']);
    expect(result.every((r) => r.vendor_id === 'vendorA')).toBe(true);
  });

  it('an admin impersonating vendor A cannot retrieve vendor B records', () => {
    const store = makeStore(records, admin);
    const aOnly = store.filter(vendorScope('vendorA'));
    expect(aOnly.some((r) => r.vendor_id === 'vendorB')).toBe(false);
  });

  it('a create scoped with vendorScope attributes to the impersonated vendor, not the admin', () => {
    const store = makeStore(records, admin);
    const rec = store.create({ name: 'Burger', ...vendorScope('vendorA') });
    expect(rec.vendor_id).toBe('vendorA');
    expect(rec.vendor_id).not.toBe(admin.id);
  });

  it('a create without a vendor id fails loudly instead of defaulting to the session user', () => {
    const store = makeStore(records, admin);
    expect(() => store.create({ name: 'Burger', ...vendorScope(undefined) })).toThrow();
  });
});