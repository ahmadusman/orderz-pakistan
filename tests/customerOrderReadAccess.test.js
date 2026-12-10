import { describe, it, expect } from 'vitest';
import { resolveCustomerOrderAccess, isCustomerOwnOrder } from '../base44/shared/customerOrderProjection.ts';
import { signGuestSession, verifyGuestSession, hashQrToken } from '../base44/shared/tablesideAuth.ts';
import { buildWhatsAppMessage } from '../src/lib/whatsappAutoOpen';

// The two identity cases the customer order data must keep serving after the
// Order RLS read was narrowed to vendor+admin:
//   1. Guests (tableside QR): an HMAC session token, NOT an authenticated
//      user — their check never goes through getCustomerOrders at all.
//   2. The tracking link: the WhatsApp "Track your delivery" link only ever
//      carries a partner dispatch URL (DeliveryDispatch.tracking_url, e.g.
//      Uber's own page); when no dispatch exists the line is dropped and no
//      OrderFlow tracking page is sent — so no anonymous Order read exists.

const order = (over = {}) => ({
  id: 'o1',
  customer_user_id: 'customer-1',
  order_number: 'W-1',
  total_amount: 30,
  ...over,
});
const vendor = { vendor_store_name: 'Testaurant', vendor_currency: 'CAD' };

describe('guest (tableside QR) identity', () => {
  it('a guest is NOT authorised on the customer order route', () => {
    expect(resolveCustomerOrderAccess(null).authorized).toBe(false);
    expect(resolveCustomerOrderAccess(undefined).authorized).toBe(false);
  });

  it('a logged-in customer is authorised for their own orders only', () => {
    const r = resolveCustomerOrderAccess({ id: 'customer-1' }, { vendor_id: 'vendor-1' });
    expect(r.authorized).toBe(true);
    expect(r.query).toEqual({ customer_user_id: 'customer-1', vendor_id: 'vendor-1' });
  });

  it('a single order is only fetchable when bound to the caller\u2019s account', () => {
    expect(isCustomerOwnOrder(order(), { id: 'customer-1' })).toBe(true);
    expect(isCustomerOwnOrder(order(), { id: 'stranger' })).toBe(false);
    expect(isCustomerOwnOrder(null, { id: 'customer-1' })).toBe(false);
  });

  it('guests keep their own access path: HMAC session tokens, independent of user auth', async () => {
    const hash = await hashQrToken('table-qr-secret');
    const table = { id: 'table-1', qr_token_hash: hash, guest_session_epoch: 3 };
    const { token } = await signGuestSession(hash, {
      table_id: 'table-1',
      session_id: 'sess-1',
      check_id: 'check-1',
      epoch: 3,
    });

    // Valid guest session authorises the check — no auth.me anywhere.
    const session = await verifyGuestSession(token, table);
    expect(session?.session_id).toBe('sess-1');
    expect(session?.check_id).toBe('check-1');

    // A forged token (signed with a different key) authorises nothing.
    const forged = token.replace(/.{20}$/, '0'.repeat(20));
    expect(await verifyGuestSession(forged, table)).toBeNull();

    // After the epoch bumps (check paid / table freed), the token dies.
    expect(await verifyGuestSession(token, { ...table, guest_session_epoch: 4 })).toBeNull();

    // A guest session from another table is not valid here.
    expect(await verifyGuestSession(token, { ...table, id: 'table-2' })).toBeNull();
  });
});

describe('tracking link in the out-for-delivery WhatsApp message', () => {
  it('with no dispatch there is NO tracking link at all — the line is dropped', () => {
    const msg = buildWhatsAppMessage(order(), vendor, {}, 'out_for_delivery', null);
    expect(msg).not.toMatch(/track/i);
    expect(msg).not.toContain('http');
    // Nothing else in the message was lost either.
    expect(msg).toContain('W-1');
  });

  it('when a partner dispatch exists, the link is the partner\u2019s URL — not an OrderFlow page', () => {
    const msg = buildWhatsAppMessage(order(), vendor, {}, 'out_for_delivery', 'https://partner.example/track/dqt_9');
    expect(msg).toContain('https://partner.example/track/dqt_9');
    // No anonymous order-read surface was ever linked.
    expect(msg).not.toMatch(/order_id=|\/orders\/|\/TrackOrder/);
  });
});