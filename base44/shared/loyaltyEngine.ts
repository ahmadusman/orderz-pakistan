// Loyalty earning engine — called from createOrder when a customer places an
// order, and from the gateway capture path (browser capture, PayPal webhook,
// sweepCardPending) when an awaiting-payment order becomes real. Awards points
// on the order subtotal (points_per_currency × subtotal, with the customer's
// tier multiplier when tiers are enabled), applies the program's welcome bonus
// ONCE per wallet, and keeps the CustomerLoyalty balance and the
// LoyaltyTransaction history in lockstep.
//
// GROUP SCOPE: the program, the wallet and the ledger are keyed by the store's
// scope id (base44/shared/restaurantGroup.ts) — the admin-assigned group when
// the vendor belongs to a Restaurant Group, else the vendor's own id. Members of
// one group therefore credit ONE wallet per customer, so points earned at any
// member are spendable at every member. A standalone vendor's scope IS its
// vendor_id, so nothing about its behaviour changes. The PLAN gate stays on the
// real vendor: each member pays for their own entitlement.
//
// Earning moves a customer's balance, so a double credit is money. Three
// protections:
//   1. LEDGER CHECK — an earned/bonus row already carrying this order_id means
//      the order was credited; return without crediting again.
//   2. ORDER CLAIM — the ledger check alone races: the webhook, the sweep and
//      the browser capture can all read "no row" at the same instant. One
//      conditional updateMany flips Order.loyalty_credited false → true, and
//      only the caller that wins that write credits.
//   3. SINGLE $inc — total_points / lifetime_points / total_orders /
//      total_spent move in one atomic increment, never a read-modify-write.
//      The post-increment balance is read back once and written into the
//      ledger rows in this same path.
// The welcome bonus carries its own conditional claim on
// CustomerLoyalty.welcome_bonus_granted, so it is granted exactly once per
// wallet whether or not the customer opened their card before the first order
// (getCustomerLoyaltyView sets the same flag when it grants it).
// A failure after the increment reverses it and releases both claims, so a
// retry starts clean and no balance is ever left without its ledger row.
//
// Best-effort by design: callers wrap it in try/catch so loyalty failures can
// never block order creation or payment. Reads/writes run on the service-role
// client the caller passes in (the entities are vendor+admin restricted).

import { resolveWallet, normalizeWalletPhone } from './loyaltyWallet.ts';
import { tierForPoints } from './loyaltyTiers.ts';
import { settleReferralBonus } from './loyaltyBonuses.ts';
import { loyaltyEntitled } from './loyaltyPlan.ts';
import { groupScopeId } from './restaurantGroup.ts';

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

// One welcome bonus per wallet, claimed atomically. Returns the points this
// call actually granted (0 when the wallet already had them).
async function claimWelcomeBonus(Wallet: any, Ledger: any, customer: any, welcomePoints: number): Promise<number> {
  if (welcomePoints <= 0) return 0;
  if (customer.welcome_bonus_granted === true) return 0;

  // Wallets credited before this flag existed — an earlier order, or the bonus
  // granted when the customer opened their card — must never get it again.
  // customer.vendor_id IS the scope id (group or vendor), so this stays inside
  // the pool.
  const priorBonuses = rowsOf(await Ledger.filter({
    vendor_id: customer.vendor_id,
    customer_phone: customer.customer_phone,
    transaction_type: 'bonus',
  }));
  if (priorBonuses.some((t: any) => /welcome bonus/i.test(String(t.description || '')))) return 0;

  const claim: any = await Wallet.updateMany(
    { id: customer.id, welcome_bonus_granted: { $ne: true } },
    { $set: { welcome_bonus_granted: true } }
  );
  return Number(claim?.updated) === 1 ? welcomePoints : 0;
}

async function readBalance(Wallet: any, id: string, fallback: number): Promise<number> {
  const row = rowsOf(await Wallet.filter({ id }))[0];
  const raw = row?.total_points;
  return raw == null ? fallback : Number(raw);
}

export async function creditOrderPoints(base44: any, opts: {
  vendor_id: string;
  customer_phone: string;
  customer_user_id?: string;
  customer_name?: string;
  subtotal: number;
  order_id: string;
  order_number: string;
}): Promise<{ earned: number; welcome_bonus: number; balance: number; tier: string } | null> {
  const { vendor_id, customer_phone, subtotal, order_id, order_number } = opts;
  if (!order_id || !customer_phone) return null;

  const Order = base44.asServiceRole.entities.Order;
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;

  // THE POOLING SCOPE for this store: its admin-assigned restaurant group, or
  // its own vendor id when standalone (unchanged behaviour). Resolved from the
  // STORE's profile server-side — never from an order or request body.
  const storeProfile = rowsOf(
    await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id })
  )[0] || null;
  const scope_id = groupScopeId(storeProfile || { vendor_id });

  const program = rowsOf(await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: scope_id, is_active: true }))[0];
  if (!program) return null;

  // PLAN GATE: loyalty is a Standard-and-above module. Checked on the REAL
  // vendor (each group member is entitled — or not — in their own right), and
  // BEFORE the order claim, so nothing is marked credited and a later upgrade
  // earns this order's points normally.
  const plan = await loyaltyEntitled(base44, vendor_id);
  if (!plan.ok) return null;

  // Respect the vendor's minimum order amount for earning (0 = always earn).
  // Checked AFTER resolveWallet below: an order below the minimum still binds
  // the wallet to the account, it just earns no points.
  const minimum = Number(program.minimum_order_amount) || 0;

  // 1. Already credited? (a retry, or a second capture path arriving late)
  const priorLedger = rowsOf(await Ledger.filter({
    vendor_id: scope_id,
    order_id,
    transaction_type: { $in: ['earned', 'bonus'] },
  }));
  if (priorLedger.length > 0) return null;

  // 2. Claim the order with ONE conditional write — the compare-and-set that
  // makes concurrent credits of the same order impossible.
  const claim: any = await Order.updateMany(
    { id: order_id, loyalty_credited: { $ne: true } },
    { $set: { loyalty_credited: true } }
  );
  if (Number(claim?.updated) !== 1) return null;

  const releaseClaim = () =>
    Order.updateMany({ id: order_id }, { $set: { loyalty_credited: false } }).catch(() => {});

  let walletId: string | null = null;
  let walletCreated = false;
  let incremented = false;
  let earned = 0;
  let welcomeGranted = 0;

  try {
    // SINGLE-WALLET INVARIANT: resolve by user id OR normalized phone, and
    // collapse any duplicates for this person BEFORE crediting. The old
    // raw-phone lookup is what produced the duplicate-row + double-welcome bug:
    // the same human arrived as '+1 555 010 2030' on one order and
    // '15550102030' on the next.
    // Guest orders arrive with no user id: the resolver still finds/creates the
    // phone's wallet. A logged-in order arrives with one, and the resolver
    // matches BOTH keys at once — so if this account already has a wallet and
    // the order's phone maps to another, the two are merged here (collision
    // handling) instead of forking a second wallet.
    // The resolver is keyed by the SCOPE, so in a group this is the ONE wallet
    // the customer has across all members.
    const { wallet: customer } = await resolveWallet(base44, {
      vendor_id: scope_id,
      phone: customer_phone,
      user_id: opts.customer_user_id,
      reason: opts.customer_user_id ? 'account binding' : 'order earning',
    });

    // AUTO-BIND: the order's account owns this phone's wallet from now on.
    // Guarded on "still unbound", so a wallet belonging to someone else is
    // never taken over by a second account ordering with the same phone.
    if (opts.customer_user_id && customer && !customer.customer_user_id) {
      const bound: any = await Wallet.updateMany(
        {
          id: customer.id,
          $or: [{ customer_user_id: { $exists: false } }, { customer_user_id: null }],
        },
        { $set: { customer_user_id: opts.customer_user_id } }
      );
      if (Number(bound?.updated) === 1) customer.customer_user_id = opts.customer_user_id;
    }

    // Below the vendor's earning minimum: the wallet is bound above, but no
    // points move and the claim is given back.
    if (subtotal < minimum) {
      await releaseClaim();
      return null;
    }

    // Ledger rows follow the wallet's own phone — after a merge that is the
    // phone the surviving record kept, so the card still shows its history.
    const walletPhone = String(customer?.customer_phone || customer_phone);
    // TIER BASIS: the rung the member's CURRENT balance sits on (loyaltyTiers.ts)
    // — so a tier moves down as well as up, and the multiplier is the one their
    // tier actually grants.
    const balanceBefore = Number(customer?.total_points) || 0;

    // Points on the order subtotal (excludes delivery/tax/fees).
    const { multiplier } = tierForPoints(program, balanceBefore);
    earned = Math.floor((Number(program.points_per_currency) || 1) * subtotal * multiplier);
    if (earned <= 0) {
      // Nothing to credit — give the claim back so a later attempt can run.
      await releaseClaim();
      return null;
    }

    const welcomePoints = Number(program.welcome_bonus_points) || 0;
    const now = new Date().toISOString();
    let balance: number;
    // The tier this order leaves the wallet on — recomputed, never carried over.
    let newTier = tierForPoints(program, balanceBefore + earned).name;

    if (customer) {
      walletId = customer.id;
      welcomeGranted = await claimWelcomeBonus(Wallet, Ledger, customer, welcomePoints);
      newTier = tierForPoints(program, balanceBefore + earned + welcomeGranted).name;

      // 3. One atomic increment — no read-modify-write anywhere on this row.
      const inc: any = await Wallet.updateMany(
        { id: customer.id },
        {
          $inc: {
            total_points: earned + welcomeGranted,
            lifetime_points: earned,
            total_orders: 1,
            total_spent: subtotal,
          },
          $set: {
            current_tier: newTier,
            last_order_date: now,
            // The account binding is owned by the guarded auto-bind above — one
            // path writes it, so a wallet already bound to a different account
            // can never be reassigned here.
          },
        }
      );
      if (Number(inc?.updated) !== 1) throw new Error('loyalty wallet disappeared before crediting');
      incremented = true;

      balance = await readBalance(Wallet, customer.id, Number(customer.total_points) || 0);
    } else {
      welcomeGranted = welcomePoints;
      newTier = tierForPoints(program, earned + welcomeGranted).name;
      const created: any = await Wallet.create({
        vendor_id: scope_id,
        customer_phone: walletPhone,
        phone_normalized: normalizeWalletPhone(walletPhone),
        customer_user_id: opts.customer_user_id || null,
        customer_name: opts.customer_name || '',
        total_points: earned + welcomeGranted,
        lifetime_points: earned,
        points_redeemed: 0,
        current_tier: newTier,
        total_orders: 1,
        total_spent: subtotal,
        last_order_date: now,
        welcome_bonus_granted: welcomeGranted > 0,
        referral_code: `REF${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      });
      walletId = created.id;
      walletCreated = true;
      incremented = true;
      balance = earned + welcomeGranted;
    }

    // Ledger, in the order the points landed: welcome bonus, then the order's
    // earn. Each row states the balance after it, both derived from the real
    // post-increment balance.
    if (welcomeGranted > 0) {
      await Ledger.create({
        vendor_id: scope_id,
        customer_phone: walletPhone,
        transaction_type: 'bonus',
        points_change: welcomeGranted,
        order_id,
        description: 'Welcome bonus points',
        balance_after: balance - earned,
      });
    }
    await Ledger.create({
      vendor_id: scope_id,
      customer_phone: walletPhone,
      transaction_type: 'earned',
      points_change: earned,
      order_id,
      description: `Earned ${earned} points on order ${order_number}`,
      balance_after: balance,
    });

    // REFERRAL BONUS — a pending referral is paid on the customer's FIRST
    // qualifying order, and this is the one place an order is credited whichever
    // capture path got here. Guarded on referral_bonus_paid, so both sides are
    // paid exactly once no matter how many orders follow. Never fails the earn.
    if (customer?.id) {
      await settleReferralBonus(base44, { wallet: customer, program, order_id }).catch(() => null);
    }

    return { earned, welcome_bonus: welcomeGranted, balance, tier: newTier };
  } catch (error) {
    // Points must never sit on a wallet with no ledger row behind them:
    // reverse this call's increment (or drop the wallet it created) and release
    // both claims, so a retry starts from a clean state.
    if (walletId) {
      if (walletCreated) {
        await Wallet.deleteMany({ id: walletId }).catch(() => {});
      } else if (incremented) {
        await Wallet.updateMany(
          { id: walletId },
          {
            $inc: {
              total_points: -(earned + welcomeGranted),
              lifetime_points: -earned,
              total_orders: -1,
              total_spent: -subtotal,
            },
          }
        ).catch(() => {});
        if (welcomeGranted > 0) {
          await Wallet.updateMany({ id: walletId }, { $set: { welcome_bonus_granted: false } }).catch(() => {});
        }
      }
    }
    await releaseClaim();
    throw error;
  }
}