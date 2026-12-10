// RESTAURANT GROUP — one pool for several SEPARATE vendors.
//
// A group is an admin-assigned `group_id` (`grp_…`) placed on each member's
// PublicVendorProfile. Members stay independent businesses — own menu, own
// orders, own money — but share ONE scope for customer-owned data:
//
//   groupScopeId(profile) = profile.group_id || profile.vendor_id
//
// An ungrouped vendor's scope IS its vendor_id, so every keyed-by-scope read
// and write is identical to the pre-group behaviour. That fallback is the
// whole point: pooling costs a standalone store nothing, byte for byte.
//
// What is pooled (all keyed by the scope id, never by a member's own id):
//   - CustomerLoyalty / LoyaltyTransaction / LoyaltyReservation → one wallet
//     and one ledger per customer for the whole group.
//   - LoyaltyProgram / LoyaltyReward → the catalog of the group's PRIMARY
//     vendor, re-keyed to the scope when the group is created, so the program
//     and rewards are defined once.
//   - Customer (CRM) → one customer profile per person across the group.
//   - Gift cards → a card sold at any member is redeemable at every member
//     (redeemGiftCard resolves the issuing vendor's group server-side).
//
// group_id is ADMIN-ONLY. It is written by manageRestaurantGroup and is never
// read from an order, loyalty, gift-card or checkout request body.

export const GROUP_ID_PREFIX = 'grp_';

/** The pooling key for a vendor: its group, or the vendor itself when standalone. */
export function groupScopeId(profile: any): string {
  const group = String(profile?.group_id || '').trim();
  if (group) return group;
  return String(profile?.vendor_id || '');
}

export function newGroupId(): string {
  const bytes = new Uint32Array(8);
  crypto.getRandomValues(bytes);
  const raw = Array.from(bytes, (b) => b.toString(36)).join('');
  return `${GROUP_ID_PREFIX}${raw.slice(0, 16)}`;
}

export function isGroupId(value: any): boolean {
  return /^grp_[a-z0-9]{6,}$/.test(String(value || '').trim());
}

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

/**
 * The scope id for a vendor id, read from that vendor's own profile.
 *
 * Callers always pass a vendor id they resolved SERVER-SIDE (the order's
 * vendor, the card's seller, the store being priced) — never one taken from a
 * request body. A missing profile falls back to the vendor id itself, so a
 * vendor with no profile row is treated as standalone (unchanged behaviour).
 */
export async function scopeIdForVendor(base44: any, vendor_id: string): Promise<string> {
  const id = String(vendor_id || '').trim();
  if (!id) return '';
  const rows = rowsOf(await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: id }));
  const profile = rows[0] || null;
  return profile ? groupScopeId(profile) : id;
}

/**
 * The CRM pool, as a pure function: fold the orders of every member store into
 * ONE customer profile per phone, keyed by the scope.
 *
 * `existing` may hold rows still keyed to a single member (created before the
 * group existed) — those are RE-KEYED to the scope through the returned `id`,
 * never duplicated. A row already on the scope wins over a legacy one for the
 * same person. Rows with no order in the window are returned untouched, so the
 * list never loses a customer.
 */
export function aggregateGroupCustomers(args: {
  orders: any[];
  existing: any[];
  scope_id: string;
}): { upserts: { id?: string; payload: any }[]; untouched: any[] } {
  const scope = String(args.scope_id || '');
  const orders = Array.isArray(args.orders) ? args.orders : [];
  const existing = Array.isArray(args.existing) ? args.existing : [];

  const byPhone = new Map<string, any>();
  for (const order of orders) {
    const phone = String(order?.customer_phone || '').trim();
    if (!phone || phone === 'N/A') continue;
    const entry = byPhone.get(phone) || {
      customer_name: order?.customer_name || 'Unknown',
      customer_phone: phone,
      customer_email: '',
      customer_address: '',
      total_orders: 0,
      total_spent: 0,
      last_order_date: '',
      first_order_date: '',
    };
    entry.total_orders += 1;
    entry.total_spent += Number(order?.total_amount) || 0;
    if (!entry.customer_email && order?.customer_email) entry.customer_email = order.customer_email;
    if (!entry.customer_address && order?.customer_address) entry.customer_address = order.customer_address;
    if (!entry.last_order_date) entry.last_order_date = order?.created_date || '';
    entry.first_order_date = order?.created_date || entry.first_order_date;
    byPhone.set(phone, entry);
  }

  const existingByPhone = new Map<string, any>();
  for (const row of existing) {
    const phone = String(row?.customer_phone || '').trim();
    if (!phone) continue;
    if (!existingByPhone.has(phone) || row.vendor_id === scope) existingByPhone.set(phone, row);
  }

  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const upserts: { id?: string; payload: any }[] = [];

  for (const [phone, data] of byPhone) {
    const row = existingByPhone.get(phone);
    upserts.push({
      id: row?.id,
      payload: {
        vendor_id: scope,
        customer_name: data.customer_name,
        customer_phone: phone,
        customer_email: data.customer_email || row?.customer_email || '',
        customer_address: data.customer_address || row?.customer_address || '',
        total_orders: data.total_orders,
        total_spent: round2(data.total_spent),
        average_order_value: data.total_orders ? round2(data.total_spent / data.total_orders) : 0,
        last_order_date: data.last_order_date || row?.last_order_date || '',
        first_order_date: data.first_order_date || row?.first_order_date || '',
        notes: row?.notes || '',
        tags: row?.tags || [],
      },
    });
    existingByPhone.delete(phone);
  }

  return { upserts, untouched: [...existingByPhone.values()] };
}

// ── WHO OWNS THE SHARED PROGRAM ────────────────────────────────────────────
//
// A group has ONE loyalty program and ONE reward catalog, keyed by the scope.
// Exactly one member may change them: the group's PRIMARY.
//
// The primary is recognised WITHOUT an extra column: manageRestaurantGroup makes
// the group id BE the first member's own vendor id, so the primary is exactly the
// member whose `vendor_id === group_id` — equivalently, whose scope IS its own id.
// Every other member is SECONDARY: same program, same catalog, read-only. A group
// whose id matches no member therefore has no primary at all (nobody but an admin
// may change it) — the rule is never bent to guess an owner.

export type GroupRole = {
  caller_vendor_id: string;
  scope_id: string;
  group_id: string;
  is_grouped: boolean;
  is_primary: boolean;
  primary_vendor_id: string;
  primary_name: string;
};



/**
 * The caller's role in its group, from the profiles themselves.
 *
 * Standalone (no group_id) is always primary of its own scope, so a store that
 * was never grouped keeps full control of its program — unchanged.
 */
export function groupRoleFrom(profile: any, members: any[] = []): GroupRole {
  const caller = String(profile?.vendor_id || '');
  const group = String(profile?.group_id || '').trim();

  if (!group) {
    return {
      caller_vendor_id: caller,
      scope_id: caller,
      group_id: '',
      is_grouped: false,
      is_primary: true,
      primary_vendor_id: caller,
      primary_name: String(profile?.vendor_store_name || ''),
    };
  }

  const pool = (Array.isArray(members) ? members : []).filter(
    (m) => String(m?.group_id || '').trim() === group
  );
  const list = pool.some((m) => String(m.vendor_id) === caller) ? pool : [...pool, profile];

  // The primary is the member whose OWN id is the group id — i.e. the one member
  // whose scope equals its own vendor id. Nobody else, and no guessing.
  const isPrimary = !!caller && caller === group;
  const primary = isPrimary
    ? profile
    : (list.find((m) => String(m.vendor_id) === group) || null);

  return {
    caller_vendor_id: caller,
    scope_id: group,
    group_id: group,
    is_grouped: true,
    is_primary: isPrimary,
    primary_vendor_id: String(primary?.vendor_id || ''),
    primary_name: String(primary?.vendor_store_name || ''),
  };
}

/** The role for a vendor id, read server-side from that vendor's own profile. */
export async function resolveGroupRole(base44: any, vendor_id: string): Promise<GroupRole> {
  const id = String(vendor_id || '').trim();
  const rows = rowsOf(await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: id }));
  const profile: any = rows[0] || { vendor_id: id, group_id: '' };
  const group = String(profile?.group_id || '').trim();
  const members = group
    ? rowsOf(await base44.asServiceRole.entities.PublicVendorProfile.filter({ group_id: group }))
    : [];
  return groupRoleFrom(profile, members);
}

/**
 * Why this caller may NOT write the shared program/rewards, or null when it may.
 *
 * The rule in one line: a write is permitted only when the caller's scope id IS
 * its own vendor id — a standalone store, or the group's primary. Every grouped
 * member whose scope is the group (a secondary) is refused.
 */
export function loyaltyWriteDenial(role: GroupRole): string | null {
  if (!role?.is_grouped) return null;
  if (role.scope_id && role.scope_id === role.caller_vendor_id) return null;
  const owner = role.primary_name || 'your group owner';
  return `Managed by your restaurant group (${owner}). Only that store can change the loyalty program or rewards.`;
}