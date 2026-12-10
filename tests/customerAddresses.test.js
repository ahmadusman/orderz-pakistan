import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateMe: vi.fn(async () => ({})),
  me: vi.fn(async () => ({ id: 'u1', customer_delivery_addresses: [] })),
}));
vi.mock('@/api/base44Client', () => ({
  base44: { auth: { updateMe: mocks.updateMe, me: mocks.me } },
}));

import {
  MAX_SAVED_ADDRESSES,
  mergeAddressList,
  removeAddressFromList,
  setDefaultInList,
  saveSavedAddresses,
  rememberAddress,
} from '../src/lib/customerAddresses';

// The saved-address rule is shared by the profile page and by the checkout
// (rememberAddress is the function CustomerCheckoutDialog calls on place order),
// so both write paths are exercised through these same functions.

const addr = (address, extra = {}) => ({ label: 'Home', address, lat: 43.6, lng: -79.4, ...extra });

describe('saved delivery addresses', () => {
  beforeEach(() => {
    mocks.updateMe.mockClear();
    mocks.me.mockClear();
    mocks.me.mockResolvedValue({ id: 'u1', customer_delivery_addresses: [] });
  });

  it('prepends the newest address and de-dupes by address text', () => {
    const list = mergeAddressList([addr('10 King St'), addr('22 Queen St')], addr('10 king   st'));
    expect(list).toHaveLength(2);
    expect(list.map((a) => a.address)).toEqual(['10 king   st', '22 Queen St']);
  });

  it('keeps only the five most recent addresses', () => {
    let list = [];
    for (let i = 1; i <= 7; i += 1) list = mergeAddressList(list, addr(`${i} Main St`));
    expect(list).toHaveLength(MAX_SAVED_ADDRESSES);
    expect(list.map((a) => a.address)).toEqual([
      '7 Main St', '6 Main St', '5 Main St', '4 Main St', '3 Main St',
    ]);
  });

  it('makes the first saved address the default and keeps it on the next save', () => {
    const first = mergeAddressList([], addr('1 Main St'));
    expect(first[0].is_default).toBe(true);

    const next = mergeAddressList(first, addr('2 Main St'));
    expect(next.find((a) => a.is_default)?.address).toBe('1 Main St');
  });

  it('moves the default and always keeps exactly one', () => {
    // Newest is first: saving '2 Main St' second puts it at index 0.
    const list = mergeAddressList(mergeAddressList([], addr('1 Main St')), addr('2 Main St'));
    const moved = setDefaultInList(list, list[0].id);
    expect(moved.filter((a) => a.is_default)).toHaveLength(1);
    expect(moved.find((a) => a.is_default).address).toBe('2 Main St');

    const remaining = removeAddressFromList(moved, moved[1].id);
    expect(remaining).toHaveLength(1);
    expect(remaining.filter((a) => a.is_default)).toHaveLength(1);
  });

  it('saveSavedAddresses never writes more than five', async () => {
    const many = Array.from({ length: 8 }, (_, i) => addr(`${i + 1} Main St`));
    await saveSavedAddresses(many);
    expect(mocks.updateMe.mock.calls[0][0].customer_delivery_addresses).toHaveLength(MAX_SAVED_ADDRESSES);
  });

  it('rememberAddress (the checkout save path) caps the stored list on the customer’s own record', async () => {
    // Stored newest-first, so '1 Main St' is the oldest and the one to fall off.
    mocks.me.mockResolvedValueOnce({
      id: 'u1',
      customer_delivery_addresses: Array.from({ length: 5 }, (_, i) => addr(`${5 - i} Main St`)),
    });

    const next = await rememberAddress({ address: '9 New Ave', lat: 1, lng: 2 });

    const written = mocks.updateMe.mock.calls[0][0].customer_delivery_addresses;
    expect(next).toHaveLength(MAX_SAVED_ADDRESSES);
    expect(written).toHaveLength(MAX_SAVED_ADDRESSES);
    expect(written[0].address).toBe('9 New Ave');
    expect(written.map((a) => a.address)).not.toContain('1 Main St');
  });

  it('ignores an empty address and writes nothing', async () => {
    expect(await rememberAddress({ address: '   ' })).toBeNull();
    expect(mocks.updateMe).not.toHaveBeenCalled();
  });
});