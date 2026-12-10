// Client mirror of base44/shared/restaurantGroup.ts — the browser build cannot
// import base44/shared, so the one function the client needs is kept here.
// Keep the two in step: tests/restaurantGroup.test.js asserts they agree.
//
// groupScopeId(profile) = the admin-assigned group_id, else the vendor's own id
// (standalone). Everything customer-owned (loyalty wallets, gift cards, the CRM
// profile) is keyed by this scope, so an ungrouped vendor is unaffected.
export function groupScopeId(profile) {
  const group = String(profile?.group_id || '').trim();
  if (group) return group;
  return String(profile?.vendor_id || '');
}