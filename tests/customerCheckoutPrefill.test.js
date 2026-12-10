import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateMe: vi.fn(async () => ({})),
  me: vi.fn(async () => ({ id: 'u1' })),
}));
vi.mock('@/api/base44Client', () => ({
  base44: { auth: { updateMe: mocks.updateMe, me: mocks.me } },
}));

import { prefillOrderForm, mergePrefill } from '../src/lib/customerCheckoutPrefill';
import { stashReorder, takePendingReorder, toCartLines } from '../src/lib/customerReorder';
import { rememberCheckoutCustomer, MAX_SAVED_ADDRESSES } from '../src/lib/customerAddresses';

// A minimal sessionStorage so the reorder stash can be exercised in node.
beforeEach(() => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  mocks.updateMe.mockClear();
  mocks.me.mockClear();
});

const emptyForm = {
  customer_name: '', customer_phone: '', customer_address: '', notes: '',
  payment_method: 'cash', is_scheduled: false, scheduled_for: null, pickup_time: null,
  delivery_location: null,
};

describe('checkout pre-fill (signed-in customers only)', () => {
  const user = {
    id: 'u1',
    full_name: 'Ayesha Khan',
    customer_phone: '',
    customer_whatsapp: '+1 416 555 0123',
    customer_delivery_addresses: [
      { id: 'a2', label: 'Work', address: '2 Main St', lat: 43.7, lng: -79.3, is_default: false },
      { id: 'a1', label: 'Home', address: '1 Main St', lat: 43.6, lng: -79.4, is_default: true },
    ],
  };

  it('fills name, phone (whatsapp fallback) and the DEFAULT saved address', () => {
    const pre = prefillOrderForm(user);
    expect(pre.customer_name).toBe('Ayesha Khan');
    expect(pre.customer_phone).toBe('+1 416 555 0123');
    expect(pre.customer_address).toBe('1 Main St');
    expect(pre.delivery_location).toEqual({ lat: 43.6, lng: -79.4 });
  });

  it('falls back to the newest address when none is marked default, and to null for guests', () => {
    const noDefault = { ...user, customer_delivery_addresses: [{ id: 'a2', address: '2 Main St', lat: 1, lng: 2 }] };
    expect(prefillOrderForm(noDefault).customer_address).toBe('2 Main St');
    expect(prefillOrderForm(null)).toBeNull();
  });

  it('never overwrites what the customer already typed', () => {
    const typed = { ...emptyForm, customer_name: 'Guest Name', customer_address: 'Typed St' };
    const merged = mergePrefill(typed, prefillOrderForm(user));
    expect(merged.customer_name).toBe('Guest Name');
    expect(merged.customer_address).toBe('Typed St');
    expect(merged.customer_phone).toBe('+1 416 555 0123');
  });

  it('leaves an empty form alone for a guest (null prefill)', () => {
    expect(mergePrefill(emptyForm, null)).toBe(emptyForm);
  });
});

describe('reorder hand-off to the store menu', () => {
  const order = {
    vendor_id: 'v1',
    order_number: 'P042',
    items: [
      { menu_item_id: 'm1', name: 'Chicken Biryani', quantity: 2, price: 12.5, variation: 'Large', addons: ['Raita'], customizations: [{ group: 'Spice', option: 'Mild', price_adjustment: 0 }] },
      { name: 'No id — skipped' },
    ],
  };

  it('stashes only real menu lines and hands them to the right vendor exactly once', () => {
    expect(stashReorder(order)).toBe(true);
    expect(takePendingReorder('other-vendor')).toBeNull(); // other store keeps its own stash
    const pending = takePendingReorder('v1');
    expect(pending.order_number).toBe('P042');
    expect(pending.lines).toHaveLength(1);
    expect(takePendingReorder('v1')).toBeNull(); // one-shot
  });

  it('rebuilds cart lines from the order snapshot', () => {
    stashReorder(order);
    const cart = toCartLines(takePendingReorder('v1').lines);
    expect(cart[0]).toMatchObject({
      item_id: 'm1', name: 'Chicken Biryani', quantity: 2, total: 25, variation: 'Large',
    });
    expect(cart[0].customizations[0]).toMatchObject({ group: 'Spice', name: 'Mild' });
    expect(cart[0].addons).toEqual([{ name: 'Raita' }]);
  });

  it('an order with nothing reusable stashes nothing', () => {
    expect(stashReorder({ vendor_id: 'v1', items: [{ name: 'x' }] })).toBe(false);
    expect(stashReorder({ items: order.items })).toBe(false);
  });
});

describe('remembering the customer after an order', () => {
  it('saves a changed name/phone and prepends the used address, capped at five', async () => {
    mocks.me.mockResolvedValue({
      id: 'u1',
      full_name: 'Old Name',
      customer_phone: '+1 000',
      customer_delivery_addresses: Array.from({ length: MAX_SAVED_ADDRESSES }, (_, i) => ({
        id: `a${i}`, address: `${5 - i} St`, is_default: i === 0,
      })),
    });

    await rememberCheckoutCustomer({ name: 'New Name', phone: '+1 999', address: '9 New Ave', lat: 1, lng: 2 });

    const patch = mocks.updateMe.mock.calls[0][0];
    expect(patch.full_name).toBe('New Name');
    expect(patch.customer_phone).toBe('+1 999');
    expect(patch.customer_delivery_addresses[0].address).toBe('9 New Ave');
    expect(patch.customer_delivery_addresses).toHaveLength(MAX_SAVED_ADDRESSES);
    expect(patch.customer_delivery_addresses.some((a) => a.address === '1 St')).toBe(false);
    expect(patch.customer_delivery_addresses.find((a) => a.is_default)).toBeTruthy();
  });

  it('writes nothing when nothing changed and there is no address', async () => {
    mocks.me.mockResolvedValue({ id: 'u1', full_name: 'Same', customer_phone: '+1 999', customer_delivery_addresses: [] });
    await rememberCheckoutCustomer({ name: 'Same', phone: '+1 999' });
    expect(mocks.updateMe).not.toHaveBeenCalled();
  });

  it('does nothing for a guest', async () => {
    mocks.me.mockResolvedValue(null);
    await rememberCheckoutCustomer({ name: 'x', phone: 'y', address: 'z' });
    expect(mocks.updateMe).not.toHaveBeenCalled();
  });
});