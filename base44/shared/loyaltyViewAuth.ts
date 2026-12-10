// Identity rules for the customer-facing loyalty view (getCustomerLoyaltyView).
// The phone number is NOT proof of identity — only these callers may see a
// CustomerLoyalty record:
//   - the vendor who owns it (user.id === vendor_id)
//   - an admin
//   - the authenticated customer the record belongs to (bound either by the
//     record's customer_user_id or by matching the phone on the caller's own
//     User record)
// Anyone else — including unauthenticated callers — gets nothing personal.

export function normalizePhone(p: any): string {
  return String(p || '').replace(/[^0-9]/g, '');
}

export type LoyaltyViewerScope = 'full' | 'own' | 'none';

export function resolveLoyaltyViewerScope(user: any, vendorId: string): LoyaltyViewerScope {
  if (!user) return 'none';
  if (user.role === 'admin') return 'full';
  if (vendorId && user.id === vendorId) return 'full';
  return 'own';
}

// Can this authenticated non-vendor caller act on this specific record?
// A record BOUND to an account belongs to that account: a matching phone never
// overrides the binding, so two accounts that saved the same number cannot read
// or spend each other's points. Only a legacy, unbound (phone-only) record falls
// back to the phone saved on the caller's own User record.
export function canViewOwnRecord(user: any, record: any): boolean {
  if (!user || !record) return false;
  if (record.customer_user_id) return record.customer_user_id === user.id;
  const userPhone = normalizePhone(user.customer_phone);
  const recordPhone = normalizePhone(record.customer_phone);
  return !!userPhone && !!recordPhone && userPhone === recordPhone;
}