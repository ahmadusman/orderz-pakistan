import { describe, it, expect } from 'vitest';
import { resolveBalanceScope } from '../base44/shared/giftCardAccess.ts';
import { guardKeyRateLimit, rateLimit } from '../base44/shared/rateLimit.ts';

// validate_only must be scoped: cards from other vendors answer with the same
// generic not-found error, so a code holder can neither probe balances across
// the platform nor confirm a code exists elsewhere. Scope is an identity (the
// issuing vendor, or a shared non-empty admin group) — never a store name, so
// renaming a store to match a target cannot unlock its cards. Per-CODE rate
// limiting backs that up against brute force.

const card = (over = {}) => ({
  vendor_id: 'vendor-1',
  vendor_name: 'Pizza Palace',
  is_multi_branch: false,
  ...over,
});

describe('resolveBalanceScope', () => {
  it('in scope for the issuing vendor', () => {
    expect(resolveBalanceScope(card(), { id: 'vendor-1', store_name: 'Pizza Palace' }).in_scope).toBe(true);
  });

  it('out of scope for any other vendor', () => {
    expect(resolveBalanceScope(card(), { id: 'vendor-2', store_name: 'Burger Barn' }).in_scope).toBe(false);
  });

  it('out of scope for a different vendor with the SAME normalized name (the name bug)', () => {
    expect(resolveBalanceScope(card({ is_multi_branch: true }), { id: 'attacker-9', store_name: 'Pizza Palace' }).in_scope).toBe(false);
    expect(resolveBalanceScope(card({ is_multi_branch: true }), { id: 'attacker-9', store_name: 'pizza  PALACE!' }).in_scope).toBe(false);
  });

  it('in scope for a shared non-empty group_id', () => {
    expect(
      resolveBalanceScope(card(), { id: 'vendor-2', group_id: 'group-abc' }, 'group-abc').in_scope
    ).toBe(true);
  });

  it('out of scope for different or empty group_ids', () => {
    expect(resolveBalanceScope(card(), { id: 'vendor-2', group_id: 'group-xyz' }, 'group-abc').in_scope).toBe(false);
    expect(resolveBalanceScope(card(), { id: 'vendor-2', group_id: '' }, '').in_scope).toBe(false);
    expect(resolveBalanceScope(card(), { id: 'vendor-2', group_id: 'group-abc' }, '').in_scope).toBe(false);
    expect(resolveBalanceScope(card(), { id: 'vendor-2' }, 'group-abc').in_scope).toBe(false);
  });

  it('is vendor-only while no group_id is supplied (group feature dormant)', () => {
    // The caller omits cardGroupId today, so a shared-group vendor is still
    // out of scope until the Restaurant Group feature passes it in.
    expect(resolveBalanceScope(card(), { id: 'vendor-2', group_id: 'group-abc' }).in_scope).toBe(false);
  });

  it('a caller with no vendor context is out of scope', () => {
    expect(resolveBalanceScope(card(), null).in_scope).toBe(false);
    expect(resolveBalanceScope(card(), { id: '', store_name: '' }).in_scope).toBe(false);
    expect(resolveBalanceScope(card(), { id: '', group_id: 'group-abc' }, 'group-abc').in_scope).toBe(false);
  });
});

describe('per-code rate limiting', () => {
  it('throttles balance probes per code, not just per caller', async () => {
    // Unique key so the shared in-memory bucket isn't polluted by other tests.
    const key = `gc:TEST-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const req = () => new Request('https://app.test/functions/redeemGiftCard', {
      headers: { 'x-forwarded-for': '10.99.99.99' },
    });
    let allowed = 0;
    for (let i = 0; i < 20; i++) {
      const res = guardKeyRateLimit(req(), key, 10, 60 * 1000);
      if (res === null) allowed++;
    }
    expect(allowed).toBe(10);
  });

  it('exhausting the per-code budget produces a 429 response', () => {
    const key = `gc:TEST-429-${Date.now()}`;
    for (let i = 0; i < 10; i++) rateLimit(`key:${key}`, 10, 60 * 1000);
    const res = guardKeyRateLimit(
      new Request('https://app.test/', { headers: { 'x-forwarded-for': '10.99.99.98' } }),
      key,
      10,
      60 * 1000
    );
    expect(res).toBeInstanceOf(Response);
    expect(res.status).toBe(429);
  });
});