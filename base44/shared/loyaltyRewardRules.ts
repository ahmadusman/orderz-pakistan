// Server-side reward RULES — one place that decides whether a stored reward may
// be applied at all, and what it is worth. Both ends of a redemption go through
// it:
//   - redeemLoyaltyPoints, when the customer applies the reward (the hold), and
//   - commitReservation, when the order is really placed (the deduction).
//
// WHY: a reward carries configuration — valid_until, minimum_order_amount,
// usage_limit, tier_required — and every one of those is a promise the vendor
// made to their customers. Checking any of them on the client (or only at one
// end) means a crafted request can spend the points on a reward that is
// expired, below the minimum, already used up, or reserved for a higher tier.
// Nothing here reads a client-supplied amount or subtotal: the money comes from
// the stored reward against the SERVER-computed subtotal.
//
// Tier comparison is ordinal, using the vendor's own program tiers ordered by
// min_points (falling back to Bronze < Silver < Gold < Platinum when the
// program defines none). A customer with no tier counts as the lowest one.

import { rewardDiscountValue, roundMoney } from './loyaltyDiscount.ts';

/** Fallback ladder when a program defines no tiers. */
export const DEFAULT_TIER_LADDER = ['bronze', 'silver', 'gold', 'platinum'];

/** The vendor's tiers, lowest → highest (by min_points). */
export function tierLadderFrom(program: any): string[] {
  const tiers = Array.isArray(program?.tiers) ? program.tiers : [];
  const names = tiers
    .slice()
    .sort((a: any, b: any) => (Number(a?.min_points) || 0) - (Number(b?.min_points) || 0))
    .map((t: any) => String(t?.name || '').trim())
    .filter(Boolean);
  return names.length ? names : [...DEFAULT_TIER_LADDER];
}

/** Position of `tier` on the ladder (-1 when the name is unknown). */
export function tierRank(tier: string | null | undefined, ladder: string[]): number {
  const want = String(tier || '').trim().toLowerCase();
  if (!want) return -1;
  return ladder.findIndex((name) => name.toLowerCase() === want);
}

/**
 * What a reward actually GRANTS on the order. A discount takes money off the
 * bill; these two give something instead, and each is applied by the server from
 * ITS OWN figures:
 *   - free_item      → that menu item added as a zero-priced line (capped at one)
 *   - free_delivery  → the delivery fee zeroed on the order
 * Neither ever becomes a client-supplied amount.
 */
export type RewardGrant =
  | { type: 'free_item'; menu_item_id: string; name: string; value: number }
  | { type: 'free_delivery'; value: number };

export type RewardEligibility =
  | { ok: true; value: number; grant: RewardGrant | null }
  | { ok: false; status: number; error: string };

/**
 * May this reward be applied to an order with this SERVER subtotal, by a
 * customer on this tier? Returns the reward's own money value when it may
 * (`value` = what comes off the order total) plus the grant it carries, if any.
 */
export function checkRewardEligibility(args: {
  reward: any;
  serverSubtotal: number;
  customerTier?: string | null;
  ladder?: string[];
  nowMs?: number;
  /** SERVER-resolved price of reward.free_item_id (0 = not on the menu). */
  freeItemPrice?: number;
  /** SERVER-resolved name of reward.free_item_id, for display. */
  freeItemName?: string;
  /** SERVER-computed delivery fee on this order. */
  deliveryFee?: number;
}): RewardEligibility {
  const { reward } = args;
  const nowMs = args.nowMs ?? Date.now();
  const subtotal = Math.max(0, Number(args.serverSubtotal) || 0);

  if (!reward) return { ok: false, status: 404, error: 'This reward is no longer available.' };
  if (reward.is_active === false) {
    return { ok: false, status: 400, error: 'This reward is no longer available.' };
  }
  // valid_until — stored date, never the client's idea of "now".
  if (reward.valid_until && new Date(reward.valid_until).getTime() < nowMs) {
    return { ok: false, status: 400, error: 'This reward has expired.' };
  }
  // usage_limit — a real cap on how many times the reward may be redeemed.
  const limit = reward.usage_limit == null ? null : Number(reward.usage_limit);
  if (limit != null && (Number(reward.usage_count) || 0) >= limit) {
    return { ok: false, status: 400, error: 'This reward has reached its redemption limit.' };
  }
  // minimum_order_amount — against the server subtotal, so an inflated client
  // subtotal cannot unlock a reward the cart does not qualify for.
  const minimum = Number(reward.minimum_order_amount) || 0;
  if (minimum > 0 && subtotal < minimum) {
    return { ok: false, status: 400, error: `Minimum order of ${minimum} required for this reward.` };
  }
  // tier_required — the customer must already hold that tier.
  const required = String(reward.tier_required || '').trim();
  if (required) {
    const ladder = args.ladder && args.ladder.length ? args.ladder : DEFAULT_TIER_LADDER;
    const need = tierRank(required, ladder);
    if (need >= 0) {
      // No tier on the record counts as the lowest rung, never as "unknown".
      const have = Math.max(0, tierRank(args.customerTier, ladder));
      if (have < need) {
        return { ok: false, status: 403, error: `This reward requires the ${required} tier.` };
      }
    }
  }

  const type = String(reward.reward_type);

  // ── GRANT REWARDS ──────────────────────────────────────────────────────
  // free_item: the reward's own free_item_id, priced from the stored menu
  // here. Nothing comes off the bill — the item is added at zero, once.
  if (type === 'free_item') {
    const itemId = String(reward.free_item_id || '').trim();
    if (!itemId) {
      return { ok: false, status: 400, error: 'This reward has no free item configured.' };
    }
    const price = roundMoney(Math.max(0, Number(args.freeItemPrice) || 0));
    if (price <= 0) {
      return { ok: false, status: 400, error: 'The free item on this reward is not available right now.' };
    }
    return {
      ok: true,
      value: 0,
      grant: {
        type: 'free_item',
        menu_item_id: itemId,
        name: String(args.freeItemName || ''),
        value: price,
      },
    };
  }

  // free_delivery: worth exactly the SERVER-computed delivery fee, and only on
  // an order that has one to waive.
  if (type === 'free_delivery') {
    const fee = roundMoney(Math.max(0, Number(args.deliveryFee) || 0));
    if (fee <= 0) {
      return { ok: false, status: 400, error: 'This reward needs a delivery order with a delivery fee.' };
    }
    return { ok: true, value: fee, grant: { type: 'free_delivery', value: fee } };
  }

  if (!['discount_percentage', 'discount_fixed'].includes(type)) {
    return { ok: false, status: 400, error: 'This reward cannot be applied as an order discount.' };
  }

  const value = rewardDiscountValue(reward, subtotal);
  if (value <= 0) {
    return { ok: false, status: 400, error: 'This reward has no discount value on this order.' };
  }
  return { ok: true, value, grant: null };
}