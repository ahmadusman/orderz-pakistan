// LOYALTY AT THE TILL — member-code (barcode) redemption, no login.
//
// The barcode on the customer's digital loyalty card IS the credential at a
// counter or a kiosk: there is no session to authenticate, so a typed phone
// number can never redeem (possession of the card is the proof). Everything a
// reward is worth, and whether it may be applied at all, is decided HERE from
// the stored reward and the STORED menu — never from anything the till sends.
//
// The lifecycle is the online one, unchanged:
//   reserve (posLoyalty apply) → commit (the order is placed) → release
//   (reward removed, sale voided, or the hold expires).
// Points only move at commit, so an abandoned till cart never burns them.

import { checkRewardEligibility, tierLadderFrom } from './loyaltyRewardRules.ts';
import { availablePoints, reserveReward, claimReservation, releaseReservation } from './loyaltyReservation.ts';
import { expectedLineSubtotal } from './orderPricing.ts';
import { roundMoney } from './loyaltyDiscount.ts';
import { resolveWallet, normalizeWalletPhone } from './loyaltyWallet.ts';
import { tierForPoints } from './loyaltyTiers.ts';

/** Member codes are printed as digits; tolerate scanners adding spaces/dashes. */
export function normalizeMemberCode(raw: any): string {
  return String(raw ?? '').replace(/\D/g, '');
}

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

export const MEMBER_CODE_REQUIRED =
  'Scan the customer’s loyalty card to redeem — a member barcode is required.';

/**
 * The ONLY way a wallet is resolved for a redemption: its member_code, scoped
 * to this vendor. A phone number is deliberately not accepted here.
 */
export async function resolveMemberWallet(
  base44: any,
  args: { vendor_id: string; member_code: any }
): Promise<{ ok: true; wallet: any } | { ok: false; status: number; error: string }> {
  const code = normalizeMemberCode(args.member_code);
  if (!code || code.length < 6) {
    return { ok: false, status: 400, error: MEMBER_CODE_REQUIRED };
  }
  // match either the stored string or a numeric stored value
  const rows = rowsOf(
    await base44.asServiceRole.entities.CustomerLoyalty.filter({
      vendor_id: args.vendor_id,
      member_code: { $in: [code, Number(code)] },
    })
  );
  const wallet = rows[0];
  if (!wallet) {
    return { ok: false, status: 404, error: 'No loyalty card found for that code.' };
  }
  return { ok: true, wallet };
}

/** The barcode this wallet carries — echoed back so the order can prove it. */
export function walletMemberCode(wallet: any): string {
  return normalizeMemberCode(wallet?.member_code);
}

/**
 * What the till's cart is worth on the SERVER's books: every menu-priced line
 * re-priced from the stored menu, exactly the maths create_pos_order uses.
 * A line whose item does not belong to this vendor is refused.
 */
export async function posCartSubtotal(
  base44: any,
  args: { vendor_id: string; items: any[] }
): Promise<
  { ok: true; subtotal: number; menu: Map<string, any> } | { ok: false; status: number; error: string }
> {
  const menuItems = rowsOf(
    await base44.asServiceRole.entities.MenuItem.filter({ vendor_id: args.vendor_id }, '-created_date', 2000)
  );
  const menu = new Map(menuItems.map((m: any) => [m.id, m]));

  let subtotal = 0;
  for (const line of args.items || []) {
    if (!line?.menu_item_id) {
      subtotal += Number(line?.subtotal) || 0;
      continue;
    }
    const stored = menu.get(line.menu_item_id);
    if (!stored) {
      return {
        ok: false,
        status: 400,
        error: `Menu item "${line.menu_item_id}" does not belong to this store`,
      };
    }
    subtotal += expectedLineSubtotal(stored, {
      variation: line.variation || '',
      addons: Array.isArray(line.addons) ? line.addons : [],
      customizations: (line.customizations || []).map((c: any) => ({ group: c.group, option: c.option })),
      quantity: line.quantity,
    });
  }
  return { ok: true, subtotal: roundMoney(subtotal), menu };
}

/**
 * Rewards this wallet could spend at this till right now, each already run
 * through the SERVER rules (usage_limit, tier_required, minimum order, expiry)
 * and against the held-aware balance.
 *
 * free_delivery is hidden: a counter/kiosk/dine-in sale carries no delivery
 * fee to waive, so the reward has nothing to give there.
 */
export async function posRewardsFor(
  base44: any,
  args: {
    vendor_id: string;
    wallet: any;
    subtotal: number;
    menu: Map<string, any>;
  }
): Promise<{ available: number; tier: string | null; rewards: any[] }> {
  const { vendor_id, wallet, subtotal, menu } = args;

  const rewardRows = rowsOf(
    await base44.asServiceRole.entities.LoyaltyReward.filter(
      { vendor_id, is_active: true },
      'points_required',
      200
    )
  );
  const programs = rowsOf(await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id }));
  const ladder = tierLadderFrom(programs[0]);
  const available = availablePoints(wallet);

  const rewards = rewardRows.map((reward: any) => {
    const points = Math.max(0, Number(reward.points_required) || 0);

    // A delivery reward cannot be honoured on a sale with no delivery fee.
    if (reward.reward_type === 'free_delivery') {
      return {
        ...reward,
        eligible: false,
        error: 'Delivery rewards only apply to delivery orders.',
        value: 0,
        grant: null,
        affordable: available >= points,
      };
    }

    const freeItemId = String(reward.free_item_id || '').trim();
    const freeItem = freeItemId ? menu.get(freeItemId) || null : null;
    const rule = checkRewardEligibility({
      reward,
      serverSubtotal: subtotal,
      customerTier: wallet?.current_tier,
      ladder,
      freeItemPrice: freeItem ? roundMoney(expectedLineSubtotal(freeItem, { quantity: 1 } as any)) : 0,
      freeItemName: freeItem?.name || '',
      deliveryFee: 0,
    });
    const affordable = available >= points;
    return {
      ...reward,
      eligible: rule.ok && affordable,
      error: rule.ok
        ? affordable
          ? null
          : `Needs ${points} points — this card has ${available}.`
        : rule.error,
      value: rule.ok ? rule.value : 0,
      grant: rule.ok ? rule.grant : null,
      affordable,
    };
  });

  return { available, tier: wallet?.current_tier || null, rewards };
}

/**
 * Put a reward on hold for the till's current cart. Nothing is deducted — the
 * points move only when create_pos_order commits the reservation at placement.
 */
export async function applyPosReward(
  base44: any,
  args: {
    vendor_id: string;
    member_code: any;
    reward_id: string;
    items: any[];
    idempotency_key?: string;
  }
): Promise<
  | {
      ok: true;
      reservation: any;
      reward: any;
      value: number;
      grant: any;
      subtotal: number;
      available: number;
      replayed: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const resolved = await resolveMemberWallet(base44, {
    vendor_id: args.vendor_id,
    member_code: args.member_code,
  });
  if (!resolved.ok) return resolved;
  const wallet = resolved.wallet;

  const priced = await posCartSubtotal(base44, { vendor_id: args.vendor_id, items: args.items });
  if (!priced.ok) return priced;

  const rewardRows = rowsOf(
    await base44.asServiceRole.entities.LoyaltyReward.filter({
      vendor_id: args.vendor_id,
      id: args.reward_id,
      is_active: true,
    })
  );
  const reward = rewardRows[0];
  if (!reward) return { ok: false, status: 404, error: 'This reward is no longer available.' };

  const programs = rowsOf(await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: args.vendor_id }));
  const ladder = tierLadderFrom(programs[0]);

  const freeItemId = String(reward.free_item_id || '').trim();
  const freeItem = freeItemId ? priced.menu.get(freeItemId) || null : null;
  const rules = checkRewardEligibility({
    reward,
    serverSubtotal: priced.subtotal,
    customerTier: wallet.current_tier,
    ladder,
    freeItemPrice: freeItem ? roundMoney(expectedLineSubtotal(freeItem, { quantity: 1 } as any)) : 0,
    freeItemName: freeItem?.name || '',
    deliveryFee: 0,
  });
  if (!rules.ok) return { ok: false, status: rules.status || 400, error: rules.error };

  const points = Math.max(0, Number(reward.points_required) || 0);
  const held = await reserveReward(base44, {
    vendor_id: args.vendor_id,
    wallet,
    reward,
    points,
    // What comes OFF this sale — a grant is applied by the server at
    // placement and is never also a discount.
    discountAmount: rules.grant ? 0 : rules.value,
    discountType: reward.reward_type,
    discountValue: reward.reward_value,
    idempotencyKey: String(args.idempotency_key || ''),
    orderSubtotal: priced.subtotal,
    grant: rules.grant,
  });
  if (!held.ok) return held;

  return {
    ok: true,
    reservation: held.reservation,
    reward,
    value: rules.grant ? 0 : rules.value,
    grant: rules.grant,
    subtotal: priced.subtotal,
    available: held.available ?? availablePoints(wallet),
    replayed: !!held.replayed,
  };
}

/**
 * CLAIM a till/kiosk hold for the order about to be placed.
 *
 * Both halves are required and checked together: the member_code proves the
 * card is present, and the reservation must belong to THAT card — a
 * reservation id alone can never redeem, and neither can a barcode alone.
 * The reward's rules are re-run against the SERVER subtotal here, and the row
 * is claimed with the guarded reserved → committing transition, so one hold
 * can only ever pay for one order.
 */
export async function claimPosRedemption(
  base44: any,
  args: {
    vendor_id: string;
    member_code: any;
    reservation_id: string;
    server_subtotal: number;
  }
): Promise<
  | { ok: true; claim: any; reward: any; value: number; grant: any; free_item: any }
  | { ok: false; status: number; error: string }
> {
  const resolved = await resolveMemberWallet(base44, {
    vendor_id: args.vendor_id,
    member_code: args.member_code,
  });
  if (!resolved.ok) return resolved;
  const wallet = resolved.wallet;

  const reservation = rowsOf(
    await base44.asServiceRole.entities.LoyaltyReservation.filter({ id: args.reservation_id })
  )[0];
  if (
    !reservation ||
    reservation.vendor_id !== args.vendor_id ||
    reservation.wallet_id !== wallet.id
  ) {
    return {
      ok: false,
      status: 400,
      error: 'That loyalty reward does not belong to this card. Re-apply the reward and try again.',
    };
  }

  const reward = rowsOf(
    await base44.asServiceRole.entities.LoyaltyReward.filter({
      id: reservation.reward_id,
      vendor_id: args.vendor_id,
    })
  )[0];
  if (!reward) return { ok: false, status: 404, error: 'This reward is no longer available.' };

  const programs = rowsOf(await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: args.vendor_id }));
  const freeItemId = String(reward.free_item_id || '').trim();
  const freeItemRows = freeItemId
    ? rowsOf(await base44.asServiceRole.entities.MenuItem.filter({ id: freeItemId, vendor_id: args.vendor_id }))
    : [];
  const freeItem = freeItemRows[0] || null;

  const rules = checkRewardEligibility({
    reward,
    serverSubtotal: args.server_subtotal,
    customerTier: wallet.current_tier,
    ladder: tierLadderFrom(programs[0]),
    freeItemPrice: freeItem ? roundMoney(expectedLineSubtotal(freeItem, { quantity: 1 } as any)) : 0,
    freeItemName: freeItem?.name || '',
    // A till / kiosk sale is dine-in, pickup or counter — never a delivery with
    // a fee to waive, so a free_delivery reward can never be honoured here.
    deliveryFee: 0,
  });
  if (!rules.ok) {
    // The hold can no longer be honoured: give the points straight back instead
    // of leaving them held on a sale that will never use them.
    await releaseReservation(base44, {
      reservation_id: reservation.id,
      reason: 'reward_unavailable',
    });
    return { ok: false, status: rules.status || 400, error: rules.error };
  }

  const claim = await claimReservation(base44, {
    reservation_id: reservation.id,
    vendor_id: args.vendor_id,
  });
  if (!claim.ok) return claim;

  return {
    ok: true,
    claim: claim.reservation,
    reward,
    value: rules.grant ? 0 : rules.value,
    grant: rules.grant,
    free_item: freeItem,
  };
}

// ── ATTACHING THE CUSTOMER AT THE COUNTER ──────────────────────────────────
//
// Ringing an order for a member is not a redemption: the cashier identifies the
// customer (a phone number, or the barcode on their card), the till shows their
// balance, and the order earns points when it is PAID — the existing earning
// path (creditOrderPoints) does that, keyed on the order's phone. Nothing here
// moves a point; these helpers only READ the wallet and, when the customer is
// new, create it.
//
// Everything is keyed by the store's POOLING SCOPE (group or the vendor itself),
// so a member of a restaurant group is found — and enrolled — once for the whole
// group, exactly like the online card.

/** The store's active program, keyed by its scope. Null = no loyalty to offer. */
export async function posProgramFor(base44: any, scope_id: string): Promise<any | null> {
  const rows = rowsOf(
    await base44.asServiceRole.entities.LoyaltyProgram.filter({
      vendor_id: scope_id,
      is_active: true,
    })
  );
  return rows[0] || null;
}

/**
 * The earn terms the till may show — the SAME maths creditOrderPoints applies
 * when the sale is paid: the program's rate, the member's tier multiplier (from
 * their CURRENT balance) and the earning minimum.
 */
export function posEarnTerms(program: any, wallet: any) {
  const per = Number(program?.points_per_currency) || 1;
  const { multiplier } = tierForPoints(program, Number(wallet?.total_points) || 0);
  return {
    points_per_currency: per,
    multiplier,
    minimum_order_amount: Number(program?.minimum_order_amount) || 0,
    effective_rate: per * multiplier,
  };
}

/** The member as the till sees them: identity, balance and the earn terms. */
export function posMemberView(wallet: any, program: any) {
  return {
    phone: String(wallet?.customer_phone || ''),
    name: String(wallet?.customer_name || ''),
    member_code: walletMemberCode(wallet),
    tier: String(wallet?.current_tier || tierForPoints(program, 0).name),
    total_points: Number(wallet?.total_points) || 0,
    available_points: availablePoints(wallet),
    ...posEarnTerms(program, wallet),
  };
}

/**
 * Find the customer behind what the cashier typed or scanned.
 *
 * A phone number is tried FIRST — that is what a cashier types — and only then
 * the member code a scanner emits. A code that matches no card is not an error:
 * the till offers to enroll that number instead.
 */
export async function lookupPosCustomer(
  base44: any,
  args: { scope_id: string; query: any }
): Promise<
  { ok: true; wallet: any | null; phone: string } | { ok: false; status: number; error: string }
> {
  const raw = String(args.query ?? '').trim();
  const digits = normalizeWalletPhone(raw);
  if (!digits || digits.length < 6) {
    return {
      ok: false,
      status: 400,
      error: 'Enter the customer’s phone number or scan their loyalty card.',
    };
  }

  if (digits.length >= 7) {
    const byPhone = await resolveWallet(base44, {
      vendor_id: args.scope_id,
      phone: raw,
      reason: 'pos lookup',
    });
    if (byPhone.wallet) return { ok: true, wallet: byPhone.wallet, phone: raw };
  }

  const byCode = await resolveMemberWallet(base44, {
    vendor_id: args.scope_id,
    member_code: digits,
  });
  if (byCode.ok) return { ok: true, wallet: byCode.wallet, phone: '' };

  return { ok: true, wallet: null, phone: raw };
}

// A ~12-digit numeric member code, drawn from crypto — the scannable value on
// the customer's digital card. The phone number is never put on the barcode.
function generateMemberCode(): string {
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  let out = String(1 + (bytes[0] % 9));
  for (let i = 1; i < 12; i++) out += String(bytes[i] % 10);
  return out;
}

/**
 * Enroll the customer at the counter — phone (and name when given), no OTP.
 *
 * The welcome bonus is granted here exactly as the customer's own card signup
 * grants it, so a member enrolled at the till is never short of it later. An
 * existing wallet for that number is returned untouched rather than forked.
 */
export async function registerPosCustomer(
  base44: any,
  args: { scope_id: string; phone: any; name?: any; program: any }
): Promise<
  { ok: true; wallet: any; created: boolean } | { ok: false; status: number; error: string }
> {
  const phone = String(args.phone || '').trim();
  const digits = normalizeWalletPhone(phone);
  if (digits.length < 7) {
    return { ok: false, status: 400, error: 'Enter a valid phone number to enroll the customer.' };
  }

  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;

  // Collapse duplicates first: the person may already have a wallet this exact
  // spelling of the number never matched.
  const existing = await resolveWallet(base44, {
    vendor_id: args.scope_id,
    phone,
    reason: 'pos enrollment',
  });
  if (existing.wallet) return { ok: true, wallet: existing.wallet, created: false };

  const bonus = Number(args.program?.welcome_bonus_points) || 0;
  const name = String(args.name || '').trim();

  let memberCode = '';
  for (let attempt = 0; attempt < 5 && !memberCode; attempt++) {
    const code = generateMemberCode();
    const clash = rowsOf(await Wallet.filter({ member_code: code }));
    if (!clash.length) memberCode = code;
  }

  await Wallet.create({
    vendor_id: args.scope_id,
    customer_phone: phone,
    phone_normalized: digits,
    customer_name: name,
    total_points: bonus,
    welcome_bonus_granted: bonus > 0,
    lifetime_points: 0,
    points_redeemed: 0,
    current_tier: tierForPoints(args.program, bonus).name,
    total_orders: 0,
    total_spent: 0,
    referral_code: `REF${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    ...(memberCode ? { member_code: memberCode } : {}),
  });

  if (bonus > 0) {
    await Ledger.create({
      vendor_id: args.scope_id,
      customer_phone: phone,
      transaction_type: 'bonus',
      points_change: bonus,
      description: 'Welcome bonus — enrolled at the till',
      balance_after: bonus,
    }).catch(() => null);
  }

  // Re-resolve: if the order path created a wallet for the same person at the
  // same moment, the two collapse into one instead of leaving a duplicate.
  const after = await resolveWallet(base44, {
    vendor_id: args.scope_id,
    phone,
    reason: 'pos enrollment',
  });
  const wallet =
    after.wallet ||
    rowsOf(await Wallet.filter({ vendor_id: args.scope_id, phone_normalized: digits }))[0] ||
    null;
  if (!wallet) {
    return { ok: false, status: 500, error: 'The loyalty record could not be created.' };
  }
  return { ok: true, wallet, created: true };
}