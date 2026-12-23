// ONE CUSTOMER PER PERSON.
//
// A phone is the identity of a credit customer, but it gets typed in every
// shape there is: "0300 1234567" at the till, "+92 300 1234567" in the
// dashboard, "0300-1234567" in a WhatsApp chat. Matching the raw string opens
// a SECOND book for the same person — two balances, two statements, two rows
// in the Udhaar list.
//
// So every customer lookup goes through here: the phone is reduced to its
// digits with the Pakistani country code folded into the local form, and an
// existing record is REUSED. A new Customer is created only when nothing
// matches. Every read is vendor-scoped — one store's customer is never
// returned to another.
//
// The paged read lives here (not in customerCredit.ts) so this module has no
// dependency on the ledger module that imports it.

import { readPage } from './entityPaging.ts';

/**
 * The comparable form of a phone number: digits only, with a Pakistani
 * country code folded into the local spelling so
 * `+92 300 1234567`, `0092 300 1234567`, `923001234567` and `03001234567`
 * all become `03001234567`.
 *
 * Numbers that are not Pakistani keep their digits as typed, so a Canadian
 * "416 555 0134" is still matched to "(416) 555-0134".
 */
export function normalizePhone(phone: any): string {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0092')) digits = digits.slice(4);
  else if (digits.startsWith('92') && digits.length >= 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('3')) return `0${digits}`;
  return digits;
}

/**
 * The grouping key for a person. Two records with the same key are the same
 * customer. A record with no usable phone can never be merged into another
 * (its key is unique to it), because there is nothing to prove they match.
 */
export function phoneKey(phone: any): string {
  return normalizePhone(phone);
}

/** The record that survives a merge: the oldest, so ids and history stay put. */
export function pickOldest<T extends { created_date?: string }>(list: T[]): T | null {
  if (!list || list.length === 0) return null;
  return [...list].sort((a, b) =>
    String(a?.created_date || '').localeCompare(String(b?.created_date || ''))
  )[0];
}

/** Every Customer record for one store (paged, never truncated). */
export async function readCustomers(base44: any, vendorId: string): Promise<any[]> {
  const out: any[] = [];
  let cursor: string | null = null;
  do {
    const page = await readPage(
      base44.asServiceRole.entities.Customer,
      { vendor_id: vendorId },
      { cursor, sort: 'customer_name', limit: 200 }
    );
    out.push(...page.items);
    cursor = page.next;
  } while (cursor);
  return out;
}

/** One row per PERSON: records sharing a phone are one customer. */
export function groupCustomersByPhone(customers: any[]): Map<string, any[]> {
  const groups = new Map<string, any[]>();
  for (const customer of customers || []) {
    const key = phoneKey(customer?.customer_phone) || `id:${customer?.id}`;
    const members = groups.get(key);
    if (members) members.push(customer);
    else groups.set(key, [customer]);
  }
  return groups;
}

/**
 * Find the customer a phone belongs to, however that phone was typed. An exact
 * stored match is tried first (the common case, one query); only then is the
 * whole book scanned and compared on the normalized form.
 */
export async function findCustomerByPhone(
  base44: any,
  vendorId: string,
  phone: any
): Promise<any | null> {
  const raw = String(phone ?? '').trim();
  const key = phoneKey(raw);
  if (!key) return null;

  const exact = await base44.asServiceRole.entities.Customer.filter({
    vendor_id: vendorId,
    customer_phone: raw,
  });
  if (Array.isArray(exact) && exact.length > 0) return pickOldest(exact);

  const all = await readCustomers(base44, vendorId);
  return pickOldest(all.filter((c: any) => phoneKey(c.customer_phone) === key));
}

/**
 * Reuse the person already on file, or open a book for them. This is the ONLY
 * way a Customer record should be created for a sale, a charge, a chat order
 * or a PIN enrollment.
 */
export async function findOrCreateCustomer(
  base44: any,
  vendorId: string,
  { name, phone, ...extra }: any
): Promise<{ customer: any; created: boolean }> {
  const existing = await findCustomerByPhone(base44, vendorId, phone);
  if (existing) return { customer: existing, created: false };

  const created = await base44.asServiceRole.entities.Customer.create({
    vendor_id: vendorId,
    customer_name: String(name || '').trim(),
    // Stored in the comparable form, so the next lookup matches exactly.
    customer_phone: normalizePhone(phone) || String(phone || '').trim(),
    is_credit_customer: true,
    credit_limit: 0,
    current_balance: 0,
    ...extra,
  });
  return { customer: created, created: true };
}