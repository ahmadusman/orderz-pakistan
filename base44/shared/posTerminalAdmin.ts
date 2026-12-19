// Shared helpers for POS terminal administration (dashboard list / create /
// delete). Extracted so the dashboard's terminal function and any future caller
// resolve the vendor, the platform flags and the pairing code the SAME way the
// till's gate does. Every function takes the request-scoped base44 client, so
// this module holds no state and can be imported from any backend function.

import { resolvePlatformSettings } from "./planGating.ts";

// Pairing code printed on the terminal card: XXXX-XXXX-XXXX, no look-alike
// characters (0/O, 1/I) so it can be read off a screen and typed on a tablet.
export function generateTerminalToken(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let raw = "";
  for (let i = 0; i < 12; i++) {
    raw += chars[Math.floor(Math.random() * chars.length)];
  }
  return raw.slice(0, 4) + "-" + raw.slice(4, 8) + "-" + raw.slice(8, 12);
}

// Base44 record ids are 24 hex characters. An admin-created listing carries a
// random UUID instead, and asking the User collection for one by `id` throws
// "invalid Query: ID is not Valid record id" — so a User is only looked up for
// a real record id; anything else goes straight to the profile below.
const RECORD_ID_RE = /^[0-9a-f]{24}$/i;

export async function getVendor(base44: any, vendorId: string) {
  const vendors = RECORD_ID_RE.test(vendorId || '')
    ? await base44.asServiceRole.entities.User.filter({ id: vendorId })
    : [];
  if (vendors[0]) return vendors[0];
  // Admin-created listings have NO User record — the plan lives on the
  // PublicVendorProfile. Without this fallback the dashboard's POS actions
  // resolved "no vendor" for such a listing and refused with 401, even though
  // the admin had set a package on it. claim_status "claimed" is the same cap
  // the claim flow records via is_claimed_listing.
  const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({
    vendor_id: vendorId,
  });
  const p = profiles[0];
  if (!p) return null;
  return {
    id: p.vendor_id,
    subscription_package: p.subscription_package,
    is_claimed_listing: p.claim_status === "claimed",
    vendor_store_name: p.vendor_store_name,
    vendor_currency: p.vendor_currency,
    _profile_id: p.id,
  };
}

// Same resolution the admin Feature Control panel and the till gate use: every
// 'main' record merged, newest write winning.
export async function getPlatformSettings(base44: any) {
  const all = await base44.asServiceRole.entities.PlatformSettings.filter({
    setting_key: "main",
  });
  return resolvePlatformSettings(all);
}

// The vendor a dashboard action is really for. A platform admin operating a
// vendor's dashboard ("viewing as") is still auth.me() === the ADMIN, so acting
// on the caller id listed the admin's own terminals and gated on the admin's own
// flags — the vendor's dashboard showed POS on while the gate refused with
// "switched off for this restaurant". bodyVendorId is honored ONLY for a
// platform admin, so a vendor can never act on another store.
export async function resolveActingVendor(base44: any, bodyVendorId?: string | null) {
  const me = await base44.auth.me();
  if (!me) return null;
  if (me.role === "admin" && bodyVendorId && bodyVendorId !== me.id) {
    return await getVendor(base44, bodyVendorId);
  }
  return me;
}