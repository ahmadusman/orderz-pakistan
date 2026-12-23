import { describe, it, expect } from 'vitest';
import { makeDb, makeClient } from './support/fakeBase44.js';
import {
  requestAuthorization,
  verifyAuthorizationPin,
  commitUdhaarCharge,
  peekAuthorization,
  attachPendingAuthorization,
  setCustomerPin,
  MAX_AUTH_ATTEMPTS,
} from '../base44/shared/udhaarAuth.ts';
import { hashPin, newPinSalt } from '../base44/shared/udhaarPin.ts';

// THE UDHAAR APPROVAL GATE.
//
// Every one of these pins down a way the gate could stop being a gate — the
// failure mode that matters is a debit reaching the ledger without a real,
// customer-given approval for THAT customer and THAT amount:
//   • no approval / wrong customer / wrong amount / expired / already used →
//     refused, and NOTHING is written to the ledger or the balance.
//   • three wrong PINs end the request; five consecutive misses lock the
//     customer out.
//   • one approval can never debit twice.
//   • the pad reaches the customer's phone even though the display link and the
//     approval carry different ids (the till's cart hash vs the sale's
//     client_order_id) — this was a real break: the pad silently never showed.
//   • the PIN never comes back out of any call.

const VENDOR = 'vendor-1';
const TERMINAL = 'term-1';
const CART_HASH = 'cart-hash-abc';
const CLIENT_ORDER_ID = 'client-order-xyz';

const PIN = '4821';

async function seed({ withPin = true, balance = 0 } = {}) {
  const salt = newPinSalt();
  const hash = withPin ? await hashPin(PIN, salt) : null;
  const db = makeDb({
    Customer: [
      {
        id: 'cust-1',
        vendor_id: VENDOR,
        customer_name: 'Bilal',
        customer_phone: '03001234567',
        is_credit_customer: true,
        current_balance: balance,
        udhaar_pin_set: withPin,
        udhaar_pin_hash: hash,
        udhaar_pin_salt: withPin ? salt : null,
        udhaar_pin_fail_count: 0,
      },
    ],
    CustomerDisplaySession: [
      {
        id: 'disp-1',
        vendor_id: VENDOR,
        terminal_id: TERMINAL,
        // The link is bound to the CART the QR was minted for — deliberately
        // NOT the sale's client_order_id.
        transaction_id: CART_HASH,
        session_token: 'tok-live',
        status: 'live',
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
    ],
    CustomerCreditLedger: [],
    UdhaarAuthorization: [],
  });
  const base44 = makeClient(db);
  const customer = db.tables.Customer[0];
  return { db, base44, customer };
}

function request(base44, customer, amount = 1200) {
  return requestAuthorization({
    base44,
    vendor_id: VENDOR,
    terminal_id: TERMINAL,
    customer,
    amount,
    transaction_id: CLIENT_ORDER_ID,
    cashier_id: TERMINAL,
  });
}

describe('the pad reaches the customer display', () => {
  it('pushes the request onto the till\'s live link even though the ids differ', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer);

    expect(res.status).toBe('awaiting_pin');
    expect(res.display_attached).toBe(true);
    const session = db.tables.CustomerDisplaySession[0];
    expect(session.udhaar_auth?.id).toBe(res.authorization_id);
    expect(session.udhaar_auth?.amount).toBe(1200);
    // The display payload never carries the hash or salt.
    expect(JSON.stringify(session.udhaar_auth)).not.toContain(db.tables.Customer[0].udhaar_pin_hash);
  });

  it('attaches an approval asked for BEFORE the customer scanned the QR', async () => {
    const { db, base44, customer } = await seed();
    // No display session yet: the cashier asked, the customer has not scanned.
    db.tables.CustomerDisplaySession.length = 0;
    const res = await request(base44, customer);
    expect(res.display_attached).toBe(false);

    // The customer scans: the session opens later.
    const opened = await db.entities.CustomerDisplaySession.create({
      vendor_id: VENDOR,
      terminal_id: TERMINAL,
      transaction_id: CART_HASH,
      session_token: 'tok-late',
      status: 'live',
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    });
    const attached = await attachPendingAuthorization(base44, {
      terminal_id: TERMINAL,
      session_id: opened.id,
    });
    expect(attached?.id).toBe(res.authorization_id);
  });

  it('reuses the open request instead of stacking a second approval', async () => {
    const { db, base44, customer } = await seed();
    const first = await request(base44, customer);
    const second = await request(base44, customer);
    expect(second.authorization_id).toBe(first.authorization_id);
    expect(db.tables.UdhaarAuthorization).toHaveLength(1);
  });
});

describe('a debit without a real approval is refused', () => {
  it('refuses when the customer never approved', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer);

    const out = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-1',
      amount: 1200,
    });
    expect(out.ok).toBe(false);
    expect(db.tables.CustomerCreditLedger).toHaveLength(0);
    expect(db.tables.Customer[0].current_balance).toBe(0);
  });

  it('refuses an approval given for a different amount', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer, 1200);
    await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });

    // The cashier raises the cart after the customer approved.
    const out = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-1',
      amount: 1500,
    });
    expect(out.ok).toBe(false);
    expect(db.tables.CustomerCreditLedger).toHaveLength(0);
  });

  it('refuses an approval for a different customer', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer);
    await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });
    const out = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-other',
      amount: 1200,
    });
    expect(out.ok).toBe(false);
    expect(db.tables.CustomerCreditLedger).toHaveLength(0);
  });

  it('refuses a request from another store', async () => {
    const { base44, customer } = await seed();
    const res = await request(base44, customer);
    await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });
    const peek = await peekAuthorization({
      base44,
      vendor_id: 'someone-else',
      authorization_id: res.authorization_id,
      customer_id: 'cust-1',
      amount: 1200,
    });
    expect(peek.ok).toBe(false);
  });
});

describe('the customer PIN', () => {
  it('approves on the display and commits exactly one ledger debit', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer);

    const ok = await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });
    expect(ok.ok).toBe(true);

    const out = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-1',
      amount: 1200,
      order_id: 'order-1',
      order_number: 'P001',
      cashier_id: TERMINAL,
    });
    expect(out.ok).toBe(true);

    expect(db.tables.CustomerCreditLedger).toHaveLength(1);
    const row = db.tables.CustomerCreditLedger[0];
    expect(row.type).toBe('charge');
    expect(row.amount).toBe(120000); // minor units
    expect(row.verification_method).toBe('customer_pin');
    expect(row.authorization_id).toBe(res.authorization_id);
    expect(db.tables.Customer[0].current_balance).toBe(120000);
  });

  it('cannot be spent twice', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer);
    await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });

    const first = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-1',
      amount: 1200,
    });
    const second = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-1',
      amount: 1200,
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(db.tables.CustomerCreditLedger).toHaveLength(1);
    expect(db.tables.Customer[0].current_balance).toBe(120000);
  });

  it('ends the request after too many wrong PINs and never debits', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer);

    let last;
    for (let i = 0; i < MAX_AUTH_ATTEMPTS; i += 1) {
      last = await verifyAuthorizationPin({
        base44,
        authorization_id: res.authorization_id,
        pin: '9999',
        session_token: 'tok-live',
      });
    }
    expect(last.ok).toBe(false);
    expect(last.status).toBe('failed');

    const out = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-1',
      amount: 1200,
    });
    expect(out.ok).toBe(false);
    expect(db.tables.CustomerCreditLedger).toHaveLength(0);
    expect(db.tables.Customer[0].current_balance).toBe(0);
  });

  it('refuses a display token that is not the customer\'s own session', async () => {
    const { base44, customer } = await seed();
    const res = await request(base44, customer);

    const out = await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-someone-else',
    });
    expect(out.ok).toBe(false);
  });

  it('asks a customer with no PIN to set one before approving', async () => {
    const { base44, customer } = await seed({ withPin: false });
    const res = await request(base44, customer);
    expect(res.status).toBe('needs_enrollment');

    const out = await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });
    expect(out.ok).toBe(false);
    expect(out.status).toBe('needs_enrollment');
  });

  it('enrolling a PIN and then approving commits the charge', async () => {
    const { db, base44, customer } = await seed({ withPin: false });
    const res = await request(base44, customer);

    const enrolled = await setCustomerPin({ base44, customer, pin: PIN });
    expect(enrolled.ok).toBe(true);

    const ok = await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });
    expect(ok.ok).toBe(true);

    const out = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-1',
      amount: 1200,
    });
    expect(out.ok).toBe(true);
    expect(db.tables.CustomerCreditLedger).toHaveLength(1);
  });

  it('never returns the PIN or its hash from any call', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer);
    const verified = await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });
    const blob = JSON.stringify([res, verified]);
    expect(blob).not.toContain(PIN);
    expect(blob).not.toContain(db.tables.Customer[0].udhaar_pin_hash);
    expect(blob).not.toContain(db.tables.Customer[0].udhaar_pin_salt);
  });
});

describe('expiry', () => {
  it('refuses an approval whose window has passed', async () => {
    const { db, base44, customer } = await seed();
    const res = await request(base44, customer);
    await verifyAuthorizationPin({
      base44,
      authorization_id: res.authorization_id,
      pin: PIN,
      session_token: 'tok-live',
    });

    // Wind the approval's clock back.
    const row = db.tables.UdhaarAuthorization[0];
    row.expires_at = new Date(Date.now() - 60_000).toISOString();

    const out = await commitUdhaarCharge({
      base44,
      authorization_id: res.authorization_id,
      vendor_id: VENDOR,
      customer_id: 'cust-1',
      amount: 1200,
    });
    expect(out.ok).toBe(false);
    expect(db.tables.CustomerCreditLedger).toHaveLength(0);
  });
});