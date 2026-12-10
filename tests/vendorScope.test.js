import { describe, it, expect } from 'vitest';
import { vendorScope, hasVendorScope } from '@/lib/vendorScope';

describe('vendorScope', () => {
  it('throws when vendorId is missing — never default to the session user', () => {
    expect(() => vendorScope()).toThrow();
    expect(() => vendorScope(null)).toThrow();
    expect(() => vendorScope('')).toThrow();
    expect(() => vendorScope(undefined, { status: 'pending' })).toThrow();
  });

  it('builds a filter scoped to the given vendor id', () => {
    expect(vendorScope('vendorA')).toEqual({ vendor_id: 'vendorA' });
    expect(vendorScope('vendorA', { status: 'pending' })).toEqual({
      vendor_id: 'vendorA',
      status: 'pending',
    });
  });

  it('hasVendorScope detects a non-empty vendor_id (truthy, not strictly boolean)', () => {
    expect(hasVendorScope({ vendor_id: 'vendorA' })).toBeTruthy();
    expect(hasVendorScope({ vendor_id: '' })).toBeFalsy();
    expect(hasVendorScope({ status: 'pending' })).toBeFalsy();
    expect(hasVendorScope(null)).toBeFalsy();
  });
});