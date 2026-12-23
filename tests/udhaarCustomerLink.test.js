import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { makeDb, makeClient } from './support/fakeBase44.js';
import { normalizePhone, phoneKey, findCustomerByPhone } from '../base44/shared/customerIdentity.ts';
import {
  findCreditCustomer,
  mergeDuplicateCustomers,
  receivables,
  customerStatement,
} from '../base44/shared/customerCredit.ts';
import { resolveCreditTender } from '../base44/functions/managePOSTerminal/credit.ts';

// THE UDHAAR CUSTOMER LINK.
//
// An udhaar sale belongs to a person, and a person is a phone. These pin down
// the two halves of that rule:
//   • the ORDER carries the credit customer (never "Walk-in Customer")
//   • the BOOK holds ONE record per person, however the phone was typed

const read = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');
const VENDOR = 'vendor-1';

const customer = (over = {}) => ({
  id: 'cust-1',
  vendor_id: VENDOR,
  customer_name: 'Bilal',
  customer_phone: '03001234567',
  is_credit_customer: true,
  created_date: '2026-01-01T00:00:00.000Z',
  ...over,
});

const charge = (over = {}) => ({
  id: `row-${Math.random().toString(36).slice(2, 8)}`,
  vendor_id: VENDOR,
  customer_id: 'cust-1',
  type: 'charge',
  amount: 5000,
  created_date: '2026-02-01T00:00:00.000Z',
  ...over,
});

// ─── 1. A phone is one number, however it is typed ──────────────────────────
describe('phone identity', () => {
  it('treats +92, 0092, 92 and 0 spellings as the same number', () => {
    const same = ['03001234567', '0300 1234567', '0300-1234567', '+92 300 1234567', '0092 300 1234567', '923001234567'];
    for (const spelling of same) expect(normalizePhone(spelling)).toBe('03001234567');
    expect(new Set(same.map(phoneKey)).size).toBe(1);
  });

  it('keeps a non-Pakistani number in its own digits', () => {
    expect(normalizePhone('(416) 555-0134')).toBe('4165550134');
    expect(normalizePhone('')).toBe('');
    expect(normalizePhone(null)).toBe('');
  });

  it('reuses the record already on file instead of opening a second one', async () => {
    const db = makeDb({ Customer: [customer()] });
    const base44 = makeClient(db);

    const found = await findCustomerByPhone(base44, VENDOR, '+92 300 1234567');
    expect(found?.id).toBe('cust-1');
    expect(db.tables.Customer).toHaveLength(1);
  });

  it('never reuses another store\'s customer', async () => {
    const db = makeDb({ Customer: [customer({ vendor_id: 'vendor-2' })] });
    const base44 = makeClient(db);
    expect(await findCustomerByPhone(base44, VENDOR, '03001234567')).toBeNull();
  });

  it('does not create a duplicate when the charge arrives in another format', async () => {
    const db = makeDb({ Customer: [customer()] });
    const base44 = makeClient(db);

    const resolved = await findCreditCustomer(base44, VENDOR, { phone: '+923001234567' });
    expect(resolved.id).toBe('cust-1');
    expect(db.tables.Customer).toHaveLength(1);
  });
});

// ─── 2. Udhaar with nobody attached is refused ──────────────────────────────
describe('udhaar requires an attached customer', () => {
  it('blocks the tender and asks the cashier to attach one', async () => {
    const db = makeDb({ Customer: [] });
    const base44 = makeClient(db);

    const res = await resolveCreditTender({
      base44,
      terminal: { id: 'term-1', vendor_id: VENDOR },
      order_data: { credit_amount: 500 },
      total: 500,
      appendCheck: null,
    });

    expect(res.ok).toBe(false);
    expect(res.response.status).toBe(400);
    const body = await res.response.json();
    expect(body.needs_customer).toBe(true);
    expect(body.error).toMatch(/attach the credit customer/i);
    expect(db.tables.Customer).toHaveLength(0);
  });
});

// ─── 3. The book lists a person ONCE, with their whole balance ──────────────
describe('one row per person', () => {
  const dbWithDuplicates = () =>
    makeDb({
      Customer: [
        customer({ id: 'cust-old', customer_phone: '0300 1234567', created_date: '2026-01-01T00:00:00.000Z' }),
        customer({ id: 'cust-new', customer_phone: '+92 300 1234567', created_date: '2026-03-01T00:00:00.000Z' }),
      ],
      CustomerCreditLedger: [
        charge({ id: 'r1', customer_id: 'cust-old', amount: 5000 }),
        charge({ id: 'r2', customer_id: 'cust-new', amount: 3000 }),
      ],
    });

  it('folds two records with the same phone into one line', async () => {
    const base44 = makeClient(dbWithDuplicates());
    const data = await receivables(base44, VENDOR);

    expect(data.customers).toHaveLength(1);
    expect(data.customers[0].id).toBe('cust-old');
    expect(data.customers[0].balance_cents).toBe(8000);
    expect(data.customers_owing).toBe(1);
    expect(data.total_cents).toBe(8000);
  });

  it('the statement shows every transaction behind that balance', async () => {
    const db = dbWithDuplicates();
    const base44 = makeClient(db);
    const statement = await customerStatement(base44, VENDOR, db.tables.Customer[0]);

    expect(statement.rows).toHaveLength(2);
    expect(statement.balance_cents).toBe(8000);
  });
});

// ─── 4. The one-time cleanup ────────────────────────────────────────────────
describe('merging duplicate customer records', () => {
  const seed = () =>
    makeDb({
      Customer: [
        customer({ id: 'cust-old', customer_phone: '0300 1234567', created_date: '2026-01-01T00:00:00.000Z' }),
        customer({ id: 'cust-new', customer_phone: '+92 300 1234567', created_date: '2026-03-01T00:00:00.000Z' }),
      ],
      CustomerCreditLedger: [
        charge({ id: 'r1', customer_id: 'cust-old', amount: 5000 }),
        charge({ id: 'r2', customer_id: 'cust-new', amount: 3000 }),
      ],
      Order: [
        { id: 'ord-linked', vendor_id: VENDOR, customer_id: 'cust-new', customer_phone: '+92 300 1234567' },
        { id: 'ord-unlinked', vendor_id: VENDOR, customer_phone: '+92 300 1234567' },
      ],
      StaffActivityLog: [],
    });

  it('keeps the oldest record, repoints ledger + orders, and logs it', async () => {
    const db = seed();
    const base44 = makeClient(db);

    const res = await mergeDuplicateCustomers(base44, VENDOR, { actor: { id: 'u1', name: 'Owner' } });

    expect(res.removed).toBe(1);
    expect(db.tables.Customer).toHaveLength(1);
    const keeper = db.tables.Customer[0];
    expect(keeper.id).toBe('cust-old');
    // one balance, recomputed from the merged ledger
    expect(keeper.current_balance).toBe(8000);
    expect(db.tables.CustomerCreditLedger.every((r) => r.customer_id === 'cust-old')).toBe(true);
    // orders follow the person, linked or only phone-matched
    expect(db.tables.Order.find((o) => o.id === 'ord-linked').customer_id).toBe('cust-old');
    expect(db.tables.Order.find((o) => o.id === 'ord-unlinked').customer_id).toBe('cust-old');
    // the merge is on the record
    expect(db.tables.StaffActivityLog).toHaveLength(1);
    expect(db.tables.StaffActivityLog[0].action_description).toMatch(/Merged 1 duplicate/);
  });

  it('is a no-op on an already clean book', async () => {
    const db = seed();
    const base44 = makeClient(db);
    await mergeDuplicateCustomers(base44, VENDOR, {});
    const again = await mergeDuplicateCustomers(base44, VENDOR, {});

    expect(again.removed).toBe(0);
    expect(db.tables.Customer).toHaveLength(1);
    expect(db.tables.StaffActivityLog).toHaveLength(1);
  });

  it('never merges records that carry no usable phone', async () => {
    const db = makeDb({
      Customer: [
        customer({ id: 'a', customer_phone: '' }),
        customer({ id: 'b', customer_phone: '' }),
      ],
    });
    const base44 = makeClient(db);
    const res = await mergeDuplicateCustomers(base44, VENDOR, {});

    expect(res.removed).toBe(0);
    expect(db.tables.Customer).toHaveLength(2);
  });
});

// ─── 5. The order itself carries the credit customer ────────────────────────
describe('the udhaar order', () => {
  const entry = read('base44/functions/managePOSTerminal/entry.ts');
  const schema = read('base44/entities/Order.jsonc');

  it('declares customer_id on the Order entity', () => {
    expect(JSON.parse(schema).properties.customer_id).toBeTruthy();
  });

  it('stamps the attached credit customer, never Walk-in, on a credit sale', () => {
    expect(entry).toMatch(/customer_id: credit \? credit\.customer\.id : null/);
    expect(entry).toMatch(
      /customer_name: credit\s*\?\s*credit\.customer\.customer_name \|\| order_data\.customer_name \|\| 'Walk-in Customer'/
    );
    expect(entry).toMatch(/customer_phone: credit\s*\?\s*normalizePhone\(credit\.customer\.customer_phone\)/);
  });

  it('updates the customer\'s order totals when the charge is committed', () => {
    const credit = read('base44/functions/managePOSTerminal/credit.ts');
    expect(credit).toMatch(/total_orders: \(Number\(credit\.customer\.total_orders\) \|\| 0\) \+ 1/);
    expect(credit).toMatch(/last_order_date: now/);
    expect(credit).toMatch(/first_order_date: now/);
  });
});