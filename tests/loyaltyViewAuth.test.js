import { describe, it, expect } from 'vitest';
import { resolveLoyaltyViewerScope, canViewOwnRecord, normalizePhone } from '../base44/shared/loyaltyViewAuth.ts';

// getCustomerLoyaltyView must gate personal loyalty data on server-side
// identity — the phone in the request body is never proof of identity.

describe('resolveLoyaltyViewerScope', () => {
  it('unauthenticated callers get no personal data', () => {
    expect(resolveLoyaltyViewerScope(null, 'vendor-1')).toBe('none');
    expect(resolveLoyaltyViewerScope(undefined, 'vendor-1')).toBe('none');
  });

  it('authenticated non-vendor callers may only view their own record', () => {
    expect(resolveLoyaltyViewerScope({ id: 'customer-1', role: 'user' }, 'vendor-1')).toBe('own');
  });

  it('the vendor who owns the record and admins get full access', () => {
    expect(resolveLoyaltyViewerScope({ id: 'vendor-1', role: 'user' }, 'vendor-1')).toBe('full');
    expect(resolveLoyaltyViewerScope({ id: 'admin-1', role: 'admin' }, 'vendor-1')).toBe('full');
  });

  it('a different vendor cannot look up another vendor\u2019s customers', () => {
    expect(resolveLoyaltyViewerScope({ id: 'vendor-2', role: 'user' }, 'vendor-1')).toBe('own');
  });
});

describe('canViewOwnRecord', () => {
  it('matches on the record\u2019s customer_user_id binding', () => {
    expect(canViewOwnRecord({ id: 'customer-1' }, { customer_user_id: 'customer-1' })).toBe(true);
    expect(canViewOwnRecord({ id: 'customer-2' }, { customer_user_id: 'customer-1' })).toBe(false);
  });

  it('matches on the phone saved to the caller\u2019s own User record', () => {
    expect(canViewOwnRecord({ id: 'c1', customer_phone: '+92 300 1234567' }, { customer_phone: '923001234567' })).toBe(true);
  });

  it('a caller\u2019s phone that matches neither binding grants nothing', () => {
    expect(canViewOwnRecord({ id: 'stranger', customer_phone: '+1 555 000 1111' }, { customer_phone: '923001234567' })).toBe(false);
  });

  it('a record bound to another account is refused even when the phone matches', () => {
    // Two accounts can save the same number; the binding, not the number,
    // decides who may read or spend the points.
    expect(canViewOwnRecord(
      { id: 'c2', customer_phone: '923001234567' },
      { customer_user_id: 'c1', customer_phone: '923001234567' }
    )).toBe(false);
  });

  it('legacy records without a user binding are only reachable via phone match', () => {
    expect(canViewOwnRecord({ id: 'c1', customer_phone: '923001234567' }, { customer_phone: '923001234567' })).toBe(true);
    expect(canViewOwnRecord({ id: 'c1', customer_phone: '923001234567' }, {})).toBe(false);
  });

  it('normalizes punctuation and country codes out of comparisons', () => {
    expect(normalizePhone('+92 (300) 123-4567')).toBe('923001234567');
  });
});