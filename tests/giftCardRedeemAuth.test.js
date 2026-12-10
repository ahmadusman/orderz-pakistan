import { describe, it, expect } from 'vitest';
import { resolveRedemptionScope, sameGroup } from '../base44/shared/giftCardAccess.ts';

// Redemption scoping: money moves, so the redeeming party must be the ISSUING
// vendor (which covers its franchise branches — they share the parent
// vendor_id), or a vendor in the same admin-assigned group. A matching store
// NAME grants nothing: two unrelated restaurants can share a name, and a
// vendor could rename itself to match a target store and drain its cards.

const card = (over = {}) => ({
  vendor_id: 'vendor-1',
  vendor_name: 'Pizza Palace',
  is_multi_branch: false,
  ...over,
});

describe('resolveRedemptionScope', () => {
  it('the issuing vendor can always redeem', () => {
    expect(resolveRedemptionScope(card(), { id: 'vendor-1', store_name: 'Pizza Palace' }).allowed).toBe(true);
  });

  it('another vendor is refused with a deliberate error', () => {
    const res = resolveRedemptionScope(card(), { id: 'vendor-2', store_name: 'Burger Barn' });
    expect(res.allowed).toBe(false);
    expect(res.status).toBe(403);
    expect(res.error).toMatch(/issuing store/i);
  });

  it('a different vendor with the SAME normalized name is refused (the name bug)', () => {
    // Exactly the exploit: 'pizza  PALACE!' normalizes to the card's
    // 'pizza palace', so this used to be allowed for a multi-branch card.
    const res = resolveRedemptionScope(
      card({ is_multi_branch: true }),
      { id: 'attacker-9', store_name: 'pizza  PALACE!' }
    );
    expect(res.allowed).toBe(false);
    expect(res.status).toBe(403);
  });

  it('a multi-branch card is refused at a different chain', () => {
    const res = resolveRedemptionScope(card({ is_multi_branch: true }), { id: 'vendor-2', store_name: 'Burger Barn' });
    expect(res.allowed).toBe(false);
    expect(res.status).toBe(403);
  });

  it('a franchise branch sharing the parent vendor_id is allowed', () => {
    // Branches under one vendor share the parent id — no name needed.
    expect(resolveRedemptionScope(card({ is_multi_branch: true }), { id: 'vendor-1', store_name: 'Pizza Palace — Clifton' }).allowed).toBe(true);
  });

  it('a shared non-empty group_id allows cross-vendor redemption', () => {
    const res = resolveRedemptionScope(
      card({ vendor_id: 'vendor-1', is_multi_branch: true }),
      { id: 'vendor-2', store_name: 'Burger Barn', group_id: 'group-abc' },
      'group-abc'
    );
    expect(res.allowed).toBe(true);
  });

  it('a shared group_id is compared after trimming', () => {
    const res = resolveRedemptionScope(
      card({ vendor_id: 'vendor-1' }),
      { id: 'vendor-2', group_id: ' group-abc ' },
      'group-abc'
    );
    expect(res.allowed).toBe(true);
  });

  it('a different group_id is refused', () => {
    const res = resolveRedemptionScope(
      card({ vendor_id: 'vendor-1' }),
      { id: 'vendor-2', group_id: 'group-xyz' },
      'group-abc'
    );
    expect(res.allowed).toBe(false);
    expect(res.status).toBe(403);
  });

  it('empty or missing group_ids never match — not even each other', () => {
    const vendor = { id: 'vendor-2', group_id: '' };
    expect(resolveRedemptionScope(card(), vendor, '').allowed).toBe(false);
    expect(resolveRedemptionScope(card(), vendor, undefined).allowed).toBe(false);
    expect(resolveRedemptionScope(card(), { id: 'vendor-2' }, '').allowed).toBe(false);
    expect(resolveRedemptionScope(card(), { id: 'vendor-2' }, '   ').allowed).toBe(false);
    // One side empty, one side set: still no group match.
    expect(resolveRedemptionScope(card(), { id: 'vendor-2', group_id: 'group-abc' }, '').allowed).toBe(false);
    expect(resolveRedemptionScope(card(), { id: 'vendor-2', group_id: '' }, 'group-abc').allowed).toBe(false);
  });

  it('no vendor context at all is refused, even with a matching group', () => {
    expect(resolveRedemptionScope(card(), null).allowed).toBe(false);
    expect(resolveRedemptionScope(card(), { id: '', store_name: '' }).status).toBe(403);
    expect(resolveRedemptionScope(card(), { id: '', group_id: 'group-abc' }, 'group-abc').status).toBe(403);
  });

  it('a customer caller with no store context cannot redeem', () => {
    const res = resolveRedemptionScope(card({ is_multi_branch: true }), { id: 'customer-1', store_name: '' });
    expect(res.allowed).toBe(false);
  });
});

describe('sameGroup', () => {
  it('matches only two identical non-empty groups', () => {
    expect(sameGroup('group-abc', 'group-abc')).toBe(true);
    expect(sameGroup(' group-abc ', 'group-abc')).toBe(true);
    expect(sameGroup('group-abc', 'group-xyz')).toBe(false);
    expect(sameGroup('', '')).toBe(false);
    expect(sameGroup(undefined, undefined)).toBe(false);
    expect(sameGroup('   ', '   ')).toBe(false);
    expect(sameGroup('group-abc', undefined)).toBe(false);
    expect(sameGroup(null, 'group-abc')).toBe(false);
  });
});