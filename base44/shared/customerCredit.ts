// THE CUSTOMER CREDIT ("UDHAAR") LEDGER — canonical logic.
//
// One rule governs every surface (POS tender, vendor dashboard, reports):
// CustomerCreditLedger is the SOURCE OF TRUTH for what a customer owes. The
// customer's balance is never stored as an independent number — it is the
// running sum of their rows:
//
//     balance = Σ charge − Σ payment + Σ adjustment        (all in cents)
//
// Customer.current_balance is a CACHE of that sum, written by the functions
// below in the same operation as the row itself, so a statement can recompute
// and always agree. Nothing else may write it.
//
// MONEY IS ALWAYS INTEGER MINOR UNITS (paisa/cents). Every amount crossing this
// module is converted with toCents/fromCents (the same helpers order pricing
// uses); no float arithmetic ever touches a balance.
//
// TENANCY: every read and write is scoped by vendor_id, and the entity's RLS
// enforces the same boundary in the database — one store can never see or
// touch another's udhaar. This module never trusts a caller-supplied vendor id
// for a cross-vendor lookup: callers pass the id they resolved from the
// session/terminal and every query is filtered by it.

import { toCents, fromCents } from './tipMath.ts';
import { readPage } from './entityPaging.ts';
import { derivePaymentStatus } from './cashCompute.ts';
import {
  findCustomerByPhone,
  findOrCreateCustomer,
  groupCustomersByPhone,
  normalizePhone,
  phoneKey,
  pickOldest,
  readCustomers,
} from './customerIdentity.ts';

/** Ways a customer can hand money back against their balance. */
export const CREDIT_METHODS = ['cash', 'jazzcash', 'easypaisa', 'raast', 'bank', 'card'];

export const CREDIT_METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  jazzcash: 'JazzCash',
  easypaisa: 'EasyPaisa',
  raast: 'Raast',
  bank: 'Bank transfer',
  card: 'Card',
  adjustment: 'Adjustment',
};

export function methodLabel(method: any): string {
  return CREDIT_METHOD_LABELS[String(method || '').toLowerCase()] || 'Adjustment';
}

const DAY_MS = 86_400_000;

/** A row's signed effect on the balance, in cents. */
export function rowEffectCents(row: any): number {
  const amount = Math.trunc(Number(row?.amount) || 0);
  switch (row?.type) {
    case 'charge':
      return Math.abs(amount);
    case 'payment':
      return -Math.abs(amount);
    case 'adjustment':
      // An adjustment carries its own sign: negative writes the debt off.
      return amount;
    default:
      return 0;
  }
}

/** The balance a customer owes right now, in cents, from their rows. */
export function balanceFromRows(rows: any[]): number {
  let cents = 0;
  for (const row of rows || []) cents += rowEffectCents(row);
  return cents;
}

/**
 * The unpaid remainder of every charge, oldest first — payments consume charges
 * FIFO (the oldest debt is cleared first), which is what an aging report means
 * by "oldest unpaid charge". Payments with explicit allocations use them; any
 * legacy payment without allocations consumes whatever is still open.
 */
export function openCharges(rows: any[]): any[] {
  const sorted = [...(rows || [])].sort(
    (a, b) => new Date(a.created_date || 0).getTime() - new Date(b.created_date || 0).getTime()
  );
  const charges = sorted.filter((r) => r.type === 'charge');
  const paidByOrder: Record<string, number> = {};
  let unallocated = 0;

  for (const row of sorted) {
    if (row.type !== 'payment') continue;
    const allocations = Array.isArray(row.allocations) ? row.allocations : [];
    if (allocations.length === 0) {
      unallocated += Math.abs(Math.trunc(Number(row.amount) || 0));
      continue;
    }
    for (const a of allocations) {
      const key = String(a?.order_id || a?.order_number || '');
      if (!key) continue;
      paidByOrder[key] = (paidByOrder[key] || 0) + Math.abs(Math.trunc(Number(a.amount) || 0));
    }
  }

  const open: any[] = [];
  for (const charge of charges) {
    const key = String(charge.order_id || charge.order_number || charge.id || '');
    const amount = Math.abs(Math.trunc(Number(charge.amount) || 0));
    let applied = paidByOrder[key] || 0;
    if (unallocated > 0) {
      const take = Math.min(unallocated, Math.max(0, amount - applied));
      applied += take;
      unallocated -= take;
    }
    const remaining = Math.max(0, amount - applied);
    if (remaining > 0) {
      open.push({
        order_id: charge.order_id || '',
        order_number: charge.order_number || '',
        created_date: charge.created_date,
        amount,
        remaining_cents: remaining,
      });
    }
  }
  return open;
}

/** Whole days between a charge and now (never negative). */
export function daysOld(createdDate: any, nowMs = Date.now()): number {
  const t = new Date(createdDate || 0).getTime();
  if (!Number.isFinite(t) || t <= 0) return 0;
  return Math.max(0, Math.floor((nowMs - t) / DAY_MS));
}

/**
 * Aging for ONE customer: their whole balance sits in the bucket of their
 * oldest unpaid charge (30 / 60 / 90+ days), which is how a shopkeeper reads
 * "how long has this been owed".
 */
export function agingForRows(rows: any[], nowMs = Date.now()) {
  const balance = Math.max(0, balanceFromRows(rows));
  const open = openCharges(rows);
  const out = { current: 0, d30: 0, d60: 0, d90: 0, total: balance, oldest_days: 0 };
  if (balance === 0) return out;
  if (open.length === 0) {
    // Credit without an open charge (a manual adjustment) — treat as current.
    out.current = balance;
    return out;
  }
  const days = daysOld(open[0].created_date, nowMs);
  out.oldest_days = days;
  if (days <= 30) out.current = balance;
  else if (days <= 60) out.d30 = balance;
  else if (days <= 90) out.d60 = balance;
  else out.d90 = balance;
  return out;
}

function emptyBuckets() {
  return { current: 0, d30: 0, d60: 0, d90: 0, total: 0 };
}

export function sumBuckets(buckets: any[]) {
  const out = emptyBuckets();
  for (const b of buckets || []) {
    out.current += Number(b?.current) || 0;
    out.d30 += Number(b?.d30) || 0;
    out.d60 += Number(b?.d60) || 0;
    out.d90 += Number(b?.d90) || 0;
    out.total += Number(b?.total) || 0;
  }
  return out;
}

/** Every ledger row for one customer, vendor-scoped, oldest first. */
export async function loadLedger(base44: any, vendorId: string, customerId: string): Promise<any[]> {
  const rows: any[] = [];
  let cursor: string | null = null;
  do {
    const page = await readPage(
      base44.asServiceRole.entities.CustomerCreditLedger,
      { vendor_id: vendorId, customer_id: customerId },
      { cursor, sort: 'created_date', limit: 200 }
    );
    rows.push(...page.items);
    cursor = page.next;
  } while (cursor);
  return rows;
}

/** Every ledger row for the whole store (reports / aging), vendor-scoped. */
export async function loadVendorLedger(base44: any, vendorId: string): Promise<any[]> {
  const rows: any[] = [];
  let cursor: string | null = null;
  do {
    const page = await readPage(
      base44.asServiceRole.entities.CustomerCreditLedger,
      { vendor_id: vendorId },
      { cursor, sort: 'created_date', limit: 200 }
    );
    rows.push(...page.items);
    cursor = page.next;
  } while (cursor);
  return rows;
}

/**
 * Append one ledger row and stamp the resulting balance. The balance is
 * recomputed from the rows (never read from a client), the row is written, and
 * the Customer cache is updated in the same call — so the cache can never be
 * the only record of a movement.
 */
export async function appendLedgerRow(
  base44: any,
  {
    vendor_id,
    customer,
    type,
    amountCents,
    order_id = '',
    order_number = '',
    method = '',
    note = '',
    actor = {},
    allocations = [],
    // Charges only: the UdhaarAuthorization that approved this debit (who
    // approved it, how, and why when a manager overrode). Written in the same
    // row so the ledger itself is the audit trail.
    audit = null,
  }: any
) {
  if (!vendor_id) throw new Error('A vendor is required for a credit entry.');
  if (!customer?.id) throw new Error('A credit customer is required.');
  const amount = Math.trunc(Number(amountCents) || 0);
  if (!amount) throw new Error('Enter an amount.');

  const rows = await loadLedger(base44, vendor_id, customer.id);
  const resulting = balanceFromRows(rows) + rowEffectCents({ type, amount });

  const created = await base44.asServiceRole.entities.CustomerCreditLedger.create({
    vendor_id,
    customer_id: customer.id,
    customer_name: customer.customer_name || '',
    customer_phone: customer.customer_phone || '',
    type,
    amount,
    order_id: order_id || '',
    order_number: order_number || '',
    method: method || '',
    note: note || '',
    actor_id: actor.id || '',
    actor_name: actor.name || '',
    actor_role: actor.role || 'vendor',
    resulting_balance: resulting,
    allocations: allocations || [],
    authorization_id: audit?.authorization_id || '',
    verification_method: audit?.verification_method || '',
    authorized_at: audit?.authorized_at || '',
    cashier_id: audit?.cashier_id || '',
    manager_id: audit?.manager_id || '',
    override_reason: audit?.override_reason || '',
  });

  // Cache only — the ledger row above is the truth.
  try {
    await base44.asServiceRole.entities.Customer.update(customer.id, {
      current_balance: resulting,
      is_credit_customer: true,
    });
  } catch {
    // A failed cache write never invalidates the row; the statement recomputes.
  }

  return { row: created, balance_cents: resulting };
}

/** Record credit extended on a sale. Raises the customer's balance. */
export async function recordCharge(base44: any, opts: any) {
  const cents = toCents(opts.amount);
  if (cents <= 0) throw new Error('The credit amount must be greater than zero.');
  return await appendLedgerRow(base44, {
    ...opts,
    type: 'charge',
    amountCents: cents,
    method: '',
  });
}

/**
 * Record money received against a balance. Clears the oldest open charges
 * first, stores that allocation on the row (so aging stays exact) and settles
 * the linked orders' paid figures — a charge paid off turns its order paid.
 */
export async function recordPayment(
  base44: any,
  { vendor_id, customer, amount, method, note = '', actor = {}, order_id = '' }: any
) {
  const cents = toCents(amount);
  if (cents <= 0) throw new Error('Enter the amount received.');
  if (!CREDIT_METHODS.includes(String(method || '').toLowerCase())) {
    throw new Error('Choose how the payment was received.');
  }

  const rows = await loadLedger(base44, vendor_id, customer.id);
  const open = openCharges(rows);

  let left = cents;
  const allocations: any[] = [];
  for (const charge of open) {
    if (left <= 0) break;
    const take = Math.min(left, charge.remaining_cents);
    if (take <= 0) continue;
    allocations.push({
      order_id: charge.order_id || '',
      order_number: charge.order_number || '',
      amount: take,
    });
    left -= take;
  }

  const written = await appendLedgerRow(base44, {
    vendor_id,
    customer,
    type: 'payment',
    amountCents: cents,
    method: String(method).toLowerCase(),
    note,
    actor,
    order_id,
    allocations,
  });

  // Reflect the settled charges on their orders — amount_paid is the honest
  // collected figure, and payment_status is always DERIVED from it.
  for (const alloc of allocations) {
    if (!alloc.order_id) continue;
    try {
      const order = await base44.asServiceRole.entities.Order.get(alloc.order_id);
      if (!order || order.vendor_id !== vendor_id) continue;
      const total = Number(order.total_amount) || 0;
      const paidNow = Math.min(total, (Number(order.amount_paid) || 0) + fromCents(alloc.amount));
      await base44.asServiceRole.entities.Order.update(alloc.order_id, {
        amount_paid: paidNow,
        payment_status: derivePaymentStatus(paidNow, total),
      });
    } catch {
      // The receivable is already recorded; a failed order mirror never
      // loses money — the statement remains the source of truth.
    }
  }

  return written;
}

/** A signed correction (write-off, rounding, a mistake). */
export async function recordAdjustment(
  base44: any,
  { vendor_id, customer, amount, note = '', actor = {} }: any
) {
  const cents = toCents(amount);
  if (!cents) throw new Error('Enter an amount to adjust.');
  return await appendLedgerRow(base44, {
    vendor_id,
    customer,
    type: 'adjustment',
    amountCents: cents,
    method: 'adjustment',
    note,
    actor,
  });
}

/**
 * Every Customer record that is the SAME person as this one — a duplicate left
 * behind by a differently typed phone still carries rows that belong to this
 * statement.
 */
async function customerRecordIds(base44: any, vendorId: string, customer: any): Promise<string[]> {
  const key = phoneKey(customer?.customer_phone);
  if (!key) return [customer.id];
  const all = await readCustomers(base44, vendorId);
  const ids = all.filter((c: any) => phoneKey(c.customer_phone) === key).map((c: any) => c.id);
  return ids.includes(customer.id) ? ids : [customer.id, ...ids];
}

/** Everything a statement screen needs for one customer. */
export async function customerStatement(base44: any, vendorId: string, customer: any) {
  // A person's WHOLE book: rows from any duplicate record for the same phone
  // are part of this statement, so the detail view lists every transaction and
  // its balance is the balance the Udhaar list shows.
  const ids = await customerRecordIds(base44, vendorId, customer);
  const rows: any[] = [];
  for (const id of ids) rows.push(...(await loadLedger(base44, vendorId, id)));
  rows.sort((a, b) => String(a.created_date || '').localeCompare(String(b.created_date || '')));
  const balance = balanceFromRows(rows);
  return {
    customer: {
      id: customer.id,
      customer_name: customer.customer_name || '',
      customer_phone: customer.customer_phone || '',
      credit_limit: Math.trunc(Number(customer.credit_limit) || 0),
      current_balance: Math.trunc(Number(customer.current_balance) || 0),
      is_credit_customer: customer.is_credit_customer === true,
    },
    rows,
    balance_cents: balance,
    limit_cents: Math.trunc(Number(customer.credit_limit) || 0),
    aging: agingForRows(rows),
  };
}

/**
 * Store-wide receivables: total owed plus the aging split, computed from the
 * ledger (not from the cached balances) so the report can never drift.
 */
export async function receivables(base44: any, vendorId: string) {
  const [rows, customers] = await Promise.all([
    loadVendorLedger(base44, vendorId),
    readAllCustomers(base44, vendorId),
  ]);
  // ONE ROW PER PERSON. Two Customer records carrying the same phone are one
  // book: their ledger rows are summed and the OLDEST record represents the
  // person, so the Udhaar list can never show somebody twice. (merge
  // duplicates folds the records themselves together; this keeps the list
  // honest even before that has run.)
  const groups = groupCustomersByPhone(customers);
  const groupKeyByCustomer: Record<string, string> = {};
  for (const [key, members] of groups) {
    for (const member of members) groupKeyByCustomer[member.id] = key;
  }
  const rowsByGroup: Record<string, any[]> = {};
  for (const row of rows) {
    const key = groupKeyByCustomer[String(row?.customer_id || '')];
    if (!key) continue;
    (rowsByGroup[key] = rowsByGroup[key] || []).push(row);
  }

  const buckets: any[] = [];
  const perCustomer: any[] = [];
  let owing = 0;

  for (const [key, members] of groups) {
    const keeper = pickOldest(members) || members[0];
    const customerRows = rowsByGroup[key] || [];
    const balance = balanceFromRows(customerRows);
    if (balance > 0) owing += 1;
    const aging = agingForRows(customerRows);
    buckets.push(aging);
    perCustomer.push({
      id: keeper.id,
      customer_name: keeper.customer_name || '',
      customer_phone: keeper.customer_phone || '',
      is_credit_customer: members.some((c: any) => c.is_credit_customer === true),
      // Whether the customer has a udhaar PIN, and until when it is locked —
      // never the PIN or its hash. Drives the "Set / Reset Udhaar PIN" control.
      udhaar_pin_set: keeper.udhaar_pin_set === true,
      udhaar_pin_locked_until: keeper.udhaar_pin_locked_until || '',
      credit_limit: Math.max(0, ...members.map((c: any) => Math.trunc(Number(c.credit_limit) || 0))),
      // The balance shown is the one the ledger computes, never a stale cache.
      current_balance: balance,
      balance_cents: balance,
      oldest_days: aging.oldest_days,
    });
  }

  const aging = sumBuckets(buckets);
  return {
    aging,
    total_cents: aging.total,
    customers_owing: owing,
    customers: perCustomer.sort((a, b) => b.balance_cents - a.balance_cents),
  };
}

/** Every Customer record for one store (paged). */
export async function readAllCustomers(base44: any, vendorId: string): Promise<any[]> {
  return await readCustomers(base44, vendorId);
}

/**
 * Find the customer a credit sale is being charged to. Always vendor-scoped —
 * a phone match from another store is never returned.
 */
export async function findCreditCustomer(base44: any, vendorId: string, { customer_id, phone, name }: any) {
  if (customer_id) {
    const customer = await base44.asServiceRole.entities.Customer.get(customer_id).catch(() => null);
    if (customer && customer.vendor_id === vendorId) return customer;
  }

  // The SAME PERSON, however the phone was typed this time — never a second
  // book for a number the store already has.
  const matched = await findCustomerByPhone(base44, vendorId, phone);
  if (matched) return matched;

  if (!String(phone || '').trim() || !String(name || '').trim()) return null;
  const { customer } = await findOrCreateCustomer(base44, vendorId, { name, phone });
  return customer;
}

/**
 * ONE-TIME CLEANUP (safe to re-run): fold duplicate Customer records that
 * carry the same phone into the oldest one.
 *
 * Their ledger rows and orders are repointed at the surviving record, the
 * balance is recomputed from the merged ledger (one balance, never two caches
 * added together), the extras are removed, and the merge is written to the
 * staff activity trail. Records with no usable phone are never merged — there
 * is nothing to prove they are the same person.
 */
export async function mergeDuplicateCustomers(base44: any, vendorId: string, { actor = {} }: any = {}) {
  const customers = await readCustomers(base44, vendorId);
  const groups = groupCustomersByPhone(customers);
  const merges: any[] = [];

  for (const [, members] of groups) {
    if (members.length < 2) continue;
    const keeper = pickOldest(members) || members[0];
    const extras = members.filter((c: any) => c.id !== keeper.id);

    for (const duplicate of extras) {
      await base44.asServiceRole.entities.CustomerCreditLedger.updateMany(
        { vendor_id: vendorId, customer_id: duplicate.id },
        { $set: { customer_id: keeper.id } }
      );
      await base44.asServiceRole.entities.Order.updateMany(
        { vendor_id: vendorId, customer_id: duplicate.id },
        { $set: { customer_id: keeper.id } }
      );
    }

    // Orders that carry one of this person's spellings but no customer link
    // yet now point at the surviving record, so their history is one history.
    const phones = [
      ...new Set(
        members
          .flatMap((c: any) => [
            String(c.customer_phone || '').trim(),
            normalizePhone(c.customer_phone),
          ])
          .filter(Boolean)
      ),
    ] as string[];
    for (const phone of phones) {
      await base44.asServiceRole.entities.Order.updateMany(
        { vendor_id: vendorId, customer_phone: phone, customer_id: { $exists: false } },
        { $set: { customer_id: keeper.id } }
      );
    }

    const balance = balanceFromRows(await loadLedger(base44, vendorId, keeper.id));
    const patch: any = { current_balance: balance };
    if (members.some((c: any) => c.is_credit_customer === true)) patch.is_credit_customer = true;
    const limit = Math.max(0, ...members.map((c: any) => Math.trunc(Number(c.credit_limit) || 0)));
    if (limit > Math.trunc(Number(keeper.credit_limit) || 0)) patch.credit_limit = limit;
    if (!String(keeper.customer_phone || '').trim() && phones.length > 0) {
      patch.customer_phone = phones[0];
    }
    await base44.asServiceRole.entities.Customer.update(keeper.id, patch);

    for (const duplicate of extras) {
      await base44.asServiceRole.entities.Customer.delete(duplicate.id);
    }

    merges.push({ kept: keeper.id, removed: extras.map((c: any) => c.id), balance_cents: balance });
  }

  const removed = merges.reduce((n, m) => n + m.removed.length, 0);
  if (removed > 0) {
    try {
      await base44.asServiceRole.entities.StaffActivityLog.create({
        vendor_id: vendorId,
        staff_id: actor.id || '',
        staff_name: actor.name || 'System',
        action_type: 'settings_changed',
        action_description: `Merged ${removed} duplicate credit customer record(s) into ${merges.length} customer(s) — ledger entries and orders repointed, one balance kept.`,
        related_entity_type: 'Customer',
        related_entity_id: merges[0].kept,
      });
    } catch {
      // The merge itself is done; the trail is best-effort.
    }
  }

  return { merged: merges, removed };
}

/**
 * Whether a charge fits the customer's credit ceiling. `over` means the sale
 * would push them past it — the caller then demands a manager PIN.
 */
export function creditLimitState(balanceCents: number, limitCents: number, chargeCents: number) {
  const limit = Math.max(0, Math.trunc(Number(limitCents) || 0));
  const balance = Math.max(0, Math.trunc(Number(balanceCents) || 0));
  const charge = Math.max(0, Math.trunc(Number(chargeCents) || 0));
  const after = balance + charge;
  return {
    limit_cents: limit,
    balance_cents: balance,
    charge_cents: charge,
    after_cents: after,
    has_limit: limit > 0,
    over_limit: limit > 0 && after > limit,
    over_by_cents: limit > 0 ? Math.max(0, after - limit) : 0,
  };
}

export { toCents, fromCents };