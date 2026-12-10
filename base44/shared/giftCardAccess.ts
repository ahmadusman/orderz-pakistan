// Gift card access rules shared by redeemGiftCard (and any future caller).
//
// SCOPE IS AN IDENTITY, NEVER A NAME. A gift card is in scope only for:
//   1. the ISSUING VENDOR itself — card.vendor_id === redeemingVendor.id. This
//      already covers franchise branches, because branches under one vendor
//      share the parent vendor_id; or
//   2. a DIFFERENT vendor in the SAME admin-assigned restaurant group, and only
//      when both sides carry the same NON-EMPTY group_id.
//
// Store names are deliberately NOT part of the decision. A normalized name is
// not an identity: two unrelated restaurants with the same name used to pool —
// and drain — each other's cards, and a vendor could rename itself to match a
// target store and probe or spend its cards with only the code in hand. Money
// never crosses vendors on a name coincidence.
//
//   - REDEMPTION: money moves, so the redeeming party must be in scope. The
//     redeeming vendor is server-resolved — the ORDER's vendor for online
//     customer checkouts, the caller's own vendor for POS/till.
//   - BALANCE PROBE (validate_only): the same scope. Out-of-scope cards answer
//     with the SAME generic not-found error, so probing cannot confirm that a
//     code exists at another vendor at all.

export interface RedeemingVendor {
  id: string;
  /** Display only — never used for scoping. */
  store_name?: string;
  /** Admin-assigned restaurant group; empty/missing never matches. */
  group_id?: string;
}

export function normalizeGiftCardCode(code: any): string {
  return String(code || '').trim().toUpperCase();
}

// Kept exported for other callers and tests. No longer used for gift card
// scoping — see the note above on why a name cannot grant access.
export function normalizeVendorKey(name: any): string {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Same admin group, and BOTH sides must actually name one: an empty or missing
// group_id never matches — not even another empty one.
export function sameGroup(a: any, b: any): boolean {
  const left = String(a || '').trim();
  const right = String(b || '').trim();
  return left !== '' && left === right;
}

// `cardGroupId` is the ISSUING vendor's group_id, resolved server-side from
// that vendor's own profile — never from the card body or the caller. It is
// optional: while the Restaurant Group feature does not exist, callers omit it
// and every card is strictly vendor-only.
export function resolveRedemptionScope(
  card: any,
  redeemingVendor: RedeemingVendor | null,
  cardGroupId?: string
): { allowed: boolean; error?: string; status?: number } {
  if (!redeemingVendor || !redeemingVendor.id) {
    return {
      allowed: false,
      error: 'Gift card redemption requires the order being paid or a vendor account.',
      status: 403,
    };
  }
  if (card.vendor_id === redeemingVendor.id) return { allowed: true };
  if (sameGroup(cardGroupId, redeemingVendor.group_id)) return { allowed: true };
  return { allowed: false, error: 'This gift card can only be used at the issuing store.', status: 403 };
}

// validate_only scoping. in_scope === false must produce the generic
// not-found response (never "wrong vendor"), so balance probing stays silent
// outside the issuing vendor and its group.
export function resolveBalanceScope(
  card: any,
  requestingVendor: RedeemingVendor | null,
  cardGroupId?: string
): { in_scope: boolean } {
  if (!requestingVendor || !requestingVendor.id) return { in_scope: false };
  if (card.vendor_id === requestingVendor.id) return { in_scope: true };
  return { in_scope: sameGroup(cardGroupId, requestingVendor.group_id) };
}