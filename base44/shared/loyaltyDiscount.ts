// What a loyalty reward is actually WORTH at checkout — decided here, once,
// from the stored reward. createOrder and redeemLoyaltyPoints both go through
// this module so the price the customer sees and the money the server deducts
// can never disagree.
//
// WHY THIS EXISTS: createOrder used to apply a client-supplied
// `loyalty_discount_amount` verbatim (capped only at the subtotal). Any caller
// could send the full order total as a "loyalty discount" with an arbitrary
// reward id and mint a free order. The client amount is now only a CLAIM: it
// must match the reward's own computed value exactly, and it is never used as
// the discount itself.

export type LoyaltyRewardLike = {
  id?: string;
  reward_name?: string;
  reward_type?: string;
  reward_value?: number | string;
  points_required?: number | string;
  minimum_order_amount?: number | string | null;
  valid_until?: string | null;
  usage_limit?: number | null;
  usage_count?: number | null;
  is_active?: boolean;
};

export type LoyaltyDiscountCheck =
  | { ok: true; value: number }
  | { ok: false; status: number; error: string };

/** Reward types that pay out as a money discount on the order. */
const DISCOUNT_TYPES = ['discount_percentage', 'discount_fixed'];

/** Money rounding that matches every other price in the app. */
export function roundMoney(n: any): number {
  return Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * The reward's own face value on `baseSubtotal` (the pre-coupon item subtotal),
 * capped at that subtotal — the same maths redeemLoyaltyPoints shows the
 * customer before they confirm. Never reads a client-supplied amount.
 */
export function rewardDiscountValue(reward: LoyaltyRewardLike | null, baseSubtotal: number): number {
  const base = Math.max(0, Number(baseSubtotal) || 0);
  const value = Math.max(0, Number(reward?.reward_value) || 0);
  let amount = 0;
  if (reward?.reward_type === 'discount_percentage') amount = (base * value) / 100;
  else if (reward?.reward_type === 'discount_fixed') amount = value;
  return roundMoney(Math.min(amount, base));
}

/**
 * Verify a loyalty discount request against the stored reward.
 *
 * `clientAmount` is the amount the caller claims. It is accepted only when it
 * equals the reward's own value on the SERVER-computed subtotal (1-cent
 * tolerance for float rounding) — a tampered amount (e.g. the whole subtotal)
 * is rejected with a 400, never clamped down and applied.
 */
export function verifyLoyaltyDiscount(args: {
  reward: LoyaltyRewardLike | null | undefined;
  serverSubtotal: number;
  clientAmount?: number | string | null;
  nowMs?: number;
}): LoyaltyDiscountCheck {
  const { reward, serverSubtotal } = args;
  const nowMs = args.nowMs ?? Date.now();

  if (!reward) {
    return { ok: false, status: 404, error: 'This reward is no longer available.' };
  }
  if (reward.is_active === false) {
    return { ok: false, status: 400, error: 'This reward is no longer available.' };
  }
  if (reward.valid_until && new Date(reward.valid_until).getTime() < nowMs) {
    return { ok: false, status: 400, error: 'This reward has expired.' };
  }
  if (reward.usage_limit != null && (Number(reward.usage_count) || 0) >= Number(reward.usage_limit)) {
    return { ok: false, status: 400, error: 'This reward has reached its redemption limit.' };
  }
  const subtotal = Math.max(0, Number(serverSubtotal) || 0);
  const minimum = Number(reward.minimum_order_amount) || 0;
  if (minimum > 0 && subtotal < minimum) {
    return { ok: false, status: 400, error: `Minimum order of ${minimum} required for this reward.` };
  }
  if (!DISCOUNT_TYPES.includes(String(reward.reward_type))) {
    return { ok: false, status: 400, error: 'This reward cannot be applied as an order discount.' };
  }

  const value = rewardDiscountValue(reward, subtotal);
  if (value <= 0) {
    return { ok: false, status: 400, error: 'This reward has no discount value on this order.' };
  }

  const claimed = roundMoney(args.clientAmount);
  if (Math.abs(claimed - value) > 0.01) {
    return {
      ok: false,
      status: 400,
      error: 'Your loyalty discount could not be verified. Please re-apply the reward and try again.',
    };
  }

  return { ok: true, value };
}