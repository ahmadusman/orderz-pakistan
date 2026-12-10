import { describe, it, expect } from 'vitest';
import { resolveSubmitDecision } from '../src/lib/checkoutSubmit.js';
import { validateCustomerOrder } from '../src/lib/validateOrder.js';

// Pins the customer checkout submit contract. The defect that blocked 100% of
// customer orders lived in CustomerCheckoutDialog.handlePlaceOrder treating a
// boolean validate() result as { ok, error }: `true.ok` is undefined, so
// `!v.ok` was always true and the dialog showed a bare red-X toast and never
// called placeOrder. These tests make the decision logic pure and assert the
// { ok, error } shape cannot drift back.

describe('resolveSubmitDecision — {ok, error} shape', () => {
  it('places when validate returns {ok: true}', () => {
    expect(resolveSubmitDecision({ ok: true })).toEqual({ action: 'place' });
  });

  it('blocks and surfaces the error when validate returns {ok: false, error}', () => {
    const d = resolveSubmitDecision({ ok: false, error: 'Please enter your name' });
    expect(d.action).toBe('block');
    expect(d.error).toBe('Please enter your name');
  });

  it('blocks with a fallback when {ok:false} has no error string', () => {
    const d = resolveSubmitDecision({ ok: false });
    expect(d.action).toBe('block');
    expect(typeof d.error).toBe('string');
    expect(d.error.length).toBeGreaterThan(0);
  });
});

describe('resolveSubmitDecision — raw boolean (the original bug)', () => {
  it('does NOT silently skip on a raw true — the mismatch is caught', () => {
    const d = resolveSubmitDecision(true);
    expect(d.action).toBe('block');
    expect(typeof d.error).toBe('string');
    expect(d.error.length).toBeGreaterThan(0);
  });

  it('does NOT silently skip on a raw false — the mismatch is caught', () => {
    const d = resolveSubmitDecision(false);
    expect(d.action).toBe('block');
    expect(typeof d.error).toBe('string');
    expect(d.error.length).toBeGreaterThan(0);
  });

  it('never treats a raw boolean as place', () => {
    expect(resolveSubmitDecision(true).action).not.toBe('place');
    expect(resolveSubmitDecision(false).action).not.toBe('place');
  });
});

describe('validateCustomerOrder — returns the {ok, error} shape', () => {
  it('returns {ok: true} for a valid pickup order', () => {
    const r = validateCustomerOrder({ cart: [{ id: 'x' }], orderForm: { customer_name: 'Jane', customer_phone: '+1234', delivery_type: 'pickup' } });
    expect(r).toEqual({ ok: true });
    expect(typeof r.ok).toBe('boolean');
  });

  it('blocks on an empty cart', () => {
    const r = validateCustomerOrder({ cart: [], orderForm: { customer_name: 'Jane', customer_phone: '+1234' } });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('Your cart is empty');
  });

  it('blocks on a missing name', () => {
    const r = validateCustomerOrder({ cart: [{ id: 'x' }], orderForm: { customer_name: '  ', customer_phone: '+1234' } });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('Please enter your name');
  });

  it('blocks on a missing phone', () => {
    const r = validateCustomerOrder({ cart: [{ id: 'x' }], orderForm: { customer_name: 'Jane', customer_phone: '' } });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('Please enter your phone number');
  });

  it('blocks on a missing delivery address', () => {
    const r = validateCustomerOrder({ cart: [{ id: 'x' }], orderForm: { customer_name: 'Jane', customer_phone: '+1234', delivery_type: 'delivery', customer_address: '  ' } });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('Please enter your delivery address');
  });

  it('does not require an address for pickup', () => {
    const r = validateCustomerOrder({ cart: [{ id: 'x' }], orderForm: { customer_name: 'Jane', customer_phone: '+1234', delivery_type: 'pickup', customer_address: '' } });
    expect(r).toEqual({ ok: true });
  });

  it('always returns an object with a boolean ok (never a raw boolean)', () => {
    const cases = [
      { cart: [], orderForm: {} },
      { cart: [{ id: 'x' }], orderForm: { customer_name: 'a', customer_phone: 'b', delivery_type: 'pickup' } },
    ];
    for (const c of cases) {
      const r = validateCustomerOrder(c);
      expect(r).toBeInstanceOf(Object);
      expect(typeof r.ok).toBe('boolean');
    }
  });
});