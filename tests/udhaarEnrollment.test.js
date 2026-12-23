import { describe, it, expect } from 'vitest';
import { makeDb, makeClient } from './support/fakeBase44.js';
import { startEnrollment, ENROLLMENT_TTL_MS } from '../base44/shared/udhaarAuth.ts';

// ON-DEMAND PIN ENROLLMENT.
//
// The pad must land on the customer's OWN screen, and it must never displace a
// charge approval the cashier is waiting on. These pin down:
//   • the till's live link gets the enrollment pad (a second screen)
//   • a link holding a live charge approval is left alone — a separate,
//     short-lived enrollment session is opened for the phone instead
//   • a repeated request reuses the open enrollment instead of stacking links
//   • nothing about the PIN (or its hash) is ever put on the session

const VENDOR = 'vendor-1';
const TERMINAL = 'term-1';

function dbWith(sessions = [], customer = {}) {
  return makeDb({
    Customer: [
      {
        id: 'cust-1',
        vendor_id: VENDOR,
        customer_name: 'Bilal',
        customer_phone: '03001234567',
        is_credit_customer: true,
        udhaar_pin_set: false,
        ...customer,
      },
    ],
    CustomerDisplaySession: sessions,
    PublicVendorProfile: [{ id: 'prof-1', vendor_id: VENDOR, vendor_store_name: 'Pizza Ville' }],
  });
}

const liveSession = (over = {}) => ({
  id: 'disp-1',
  vendor_id: VENDOR,
  terminal_id: TERMINAL,
  transaction_id: 'cart-1',
  session_token: 'tok-live',
  status: 'live',
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
  ...over,
});

const enrollment = (base44, customer) =>
  startEnrollment({ base44, vendor_id: VENDOR, terminal_id: TERMINAL, customer });

describe('enrollment pad placement', () => {
  it('puts the pad on the till\'s live display session', async () => {
    const db = dbWith([liveSession()]);
    const base44 = makeClient(db);
    const res = await enrollment(base44, db.tables.Customer[0]);

    expect(res.ok).toBe(true);
    expect(res.created).toBe(false);

    const session = db.tables.CustomerDisplaySession[0];
    expect(session.udhaar_auth.mode).toBe('enrollment');
    expect(session.udhaar_auth.status).toBe('awaiting_enrollment');
    expect(session.udhaar_auth.customer_id).toBe('cust-1');
    expect(session.udhaar_auth.customer_name).toBe('Bilal');
    expect(session.udhaar_auth.amount).toBe(0);
    // The window restarts with the request, so a reused link is never stale.
    expect(new Date(session.expires_at).getTime()).toBeGreaterThan(Date.now() + 60_000);
  });

  it('never displaces a charge approval the till is waiting on', async () => {
    const db = dbWith([
      liveSession({
        udhaar_auth: { id: 'auth-1', status: 'awaiting_pin', amount: 1200 },
      }),
    ]);
    const base44 = makeClient(db);
    const res = await enrollment(base44, db.tables.Customer[0]);

    // The approval is untouched...
    expect(db.tables.CustomerDisplaySession[0].udhaar_auth.id).toBe('auth-1');
    expect(db.tables.CustomerDisplaySession[0].udhaar_auth.status).toBe('awaiting_pin');
    // ...and the customer gets a link of their own for the PIN.
    expect(res.created).toBe(true);
    expect(res.session.session_token).toBeTruthy();
    expect(res.session.session_token).not.toBe('tok-live');
    // A fresh link carries a token nobody could guess.
    expect(res.session.session_token.length).toBeGreaterThan(20);
    expect(res.session.udhaar_auth.mode).toBe('enrollment');
    expect(res.session.store_name).toBe('Pizza Ville');
    expect(db.tables.CustomerDisplaySession).toHaveLength(2);
  });

  it('reuses an open enrollment for the same customer instead of stacking', async () => {
    const db = dbWith([liveSession()]);
    const base44 = makeClient(db);
    await enrollment(base44, db.tables.Customer[0]);
    await enrollment(base44, db.tables.Customer[0]);
    expect(db.tables.CustomerDisplaySession).toHaveLength(1);
  });

  it('expires on its own and carries no PIN material', async () => {
    const db = dbWith([liveSession()]);
    const base44 = makeClient(db);
    const res = await enrollment(base44, db.tables.Customer[0]);

    const payload = db.tables.CustomerDisplaySession[0].udhaar_auth;
    const flat = JSON.stringify(payload).toLowerCase();
    expect(flat).not.toContain('pin_hash');
    expect(flat).not.toContain('salt');

    const ttl = new Date(payload.expires_at).getTime() - Date.now();
    expect(ttl).toBeLessThanOrEqual(ENROLLMENT_TTL_MS + 1000);
    expect(ttl).toBeGreaterThan(ENROLLMENT_TTL_MS - 5000);
    // The reused till link keeps the token the customer already holds.
    expect(res.session.session_token).toBe('tok-live');
  });
});