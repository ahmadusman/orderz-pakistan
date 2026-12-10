// Vendor-scoping guard for entity queries.
//
// RLS on vendor entities is `data.vendor_id === user.id OR role:admin`. An admin
// session passes the role:admin branch, so a query with NO explicit vendor_id
// returns EVERY vendor's records. Application code must never rely on RLS alone
// for vendor scoping — always pass an explicit vendor_id sourced from
// useEffectiveVendor().
//
// vendorScope(vendorId, extra) builds a filter that guarantees vendor_id is
// present. It throws if vendorId is missing, so a forgotten filter fails loudly
// in dev instead of silently leaking every vendor's data under an admin session.
//
//   import { vendorScope } from '@/lib/vendorScope';
//   base44.entities.Order.filter(vendorScope(vendorId, { status: 'pending' }));

export function vendorScope(vendorId, extra = {}) {
  if (!vendorId) {
    throw new Error(
      'vendorScope: vendorId is required — never issue a vendor-scoped query ' +
      'without an explicit vendor_id. RLS alone leaks every vendor’s records ' +
      'under an admin session.'
    );
  }
  return { vendor_id: vendorId, ...extra };
}

// True when a filter object already carries a non-empty vendor_id. Use to guard
// query sites that build filters dynamically before issuing the call.
export function hasVendorScope(filter) {
  return (
    !!filter &&
    Object.prototype.hasOwnProperty.call(filter, 'vendor_id') &&
    filter.vendor_id
  );
}