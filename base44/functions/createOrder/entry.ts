import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { computeOrderTotals, discountedBase } from '../../shared/orderPricing.ts';
import { evaluateStoreGate } from '../../shared/storeOpen.ts';
import { guardRateLimit } from '../../shared/rateLimit.ts';
import { enforceDailyOrderCap } from '../../shared/dailyOrderCap.ts';
import { creditOrderPoints } from '../../shared/loyaltyEngine.ts';
import { verifyLoyaltyDiscount, roundMoney } from '../../shared/loyaltyDiscount.ts';
import { checkRewardEligibility, tierLadderFrom } from '../../shared/loyaltyRewardRules.ts';
import {
  claimReservation,
  commitReservation,
  revertClaim,
} from '../../shared/loyaltyReservation.ts';
import { claimPosRedemption } from '../../shared/posLoyalty.ts';

// THE server-side source of truth for order creation.
//
// The client sends only *choices*: menu_item_id, quantity, variation/option/
// addon names, delivery type + address, coupon code, tip, and customer info.
// Totals are computed from the vendor's stored menu prices and settings and
// written via the service role — a direct SDK Order.create with arbitrary
// totals is blocked by RLS (admin-only create). The client can never mint an
// order with a tampered total.
//
// `trusted: true` lets an authenticated vendor/admin (POS, offline sync) create
// an order with their own line subtotals/totals (manual price edits are a
// legitimate POS feature). It is gated on base44.auth.me(), so a guest cannot
// use it. Customer-facing paths (web menu, kiosk, waiter, WhatsApp) always use
// the computed path.

import { generateToken } from '../../shared/orderToken.ts';
import { isCustomerPaymentMethodAvailable, marketForCurrency } from '../../shared/paymentGateways.ts';
import { isGatewayPaymentMethod, AWAITING_STATUS } from '../../shared/awaitingPayment.ts';
import {
  isManualTransferMethod, AWAITING_VERIFICATION_STATUS, auditEntry, appendAudit,
} from '../../shared/manualPayments.ts';
import { loadTipSettings } from '../../shared/tipSettings.ts';
import { groupScopeId } from '../../shared/restaurantGroup.ts';
import { isWithinDeliveryZone } from '../../shared/orderPricing.ts';
import { resolveVendorTaxRate } from '../../shared/taxAuthority.ts';
import { fulfilmentOf } from '../../shared/fulfilment.ts';
import { channelOf, legacySourceFor } from '../../shared/orderChannel.ts';

// ── DELIVERY AREA ────────────────────────────────────────────────────────────
// An address outside every delivery zone can never receive delivery. Pickup and
// scheduled orders stay possible for that customer, but PREPAID only: cash and
// card-on-delivery are pay-at-store and are refused. The zone test is the same
// one the pricing engine uses (named zones replace the legacy radius/polygon).
const PAY_AT_STORE_METHODS = ['cash', 'card_on_delivery'];
const isPrepaidPaymentMethod = (pm: any) =>
  !PAY_AT_STORE_METHODS.includes(String(pm || 'cash').toLowerCase());

// Where the customer actually is, resolved SERVER-SIDE so a client cannot claim
// "in area": the submitted coordinates when present, otherwise the typed
// address, forward-geocoded (the menus use the same geocoder). Null = unknown,
// in which case no area rule is applied.
async function resolveCustomerAreaLocation(address: any, deliveryLocation: any) {
  const lat = Number(deliveryLocation?.lat);
  const lng = Number(deliveryLocation?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };

  const text = String(address || '').trim();
  if (text.length < 6) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(text)}&limit=1`,
      {
        headers: { 'User-Agent': 'OrderFlow-Online/1.0 (delivery area check)', 'Accept': 'application/json' },
        signal: controller.signal,
      },
    );
    clearTimeout(timer);
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      const gLat = parseFloat(data[0].lat);
      const gLng = parseFloat(data[0].lon);
      if (Number.isFinite(gLat) && Number.isFinite(gLng)) return { lat: gLat, lng: gLng };
    }
  } catch { /* geocoder unavailable — the coordinate check above still stands */ }
  return null;
}

// Every order — online, POS, kiosk, table — gets ONE short identifier that
// serves as BOTH its order_token and order_number (e.g. "O001", "P042"). This
// replaces the old long/garbled numbers (ORD-LXK2J3K4, POS-25315682) with a
// simple per-vendor-daily sequence that reads the same in Order Management,
// POS, KDS, the Token board and receipts.

export default async function(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      vendor_id, items,
      delivery_type, customer_name, customer_phone, customer_address,
      delivery_location, coupon_code, scheduled_for, pickup_time, is_scheduled,
      tip, tip_type, tip_percent, tip_fixed,
      payment_method, payment_reference, payment_status,
      order_source, source, aggregator_platform, referring_channel,
      table_id, table_number, staff_id, staff_name, order_token,
      customer_fcm_token, customer_user_id, notes,
      trusted, order_number, status: clientStatus, client_order_id,
      loyalty_discount_amount, loyalty_reward_id, loyalty_reservation_id,
    } = body || {};

    // CHANNEL: `source` is canonical. A caller that still sends only the legacy
    // `order_source` has it expanded by channelOf(); the stored mirror is
    // derived from the canonical value alone (shared/orderChannel.ts).
    let canonicalSource = channelOf({ source, order_source });

    if (!vendor_id || typeof vendor_id !== 'string') {
      return Response.json({ error: 'vendor_id is required' }, { status: 400 });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return Response.json({ error: 'items are required' }, { status: 400 });
    }
    if (!customer_name) {
      return Response.json({ error: 'customer_name is required' }, { status: 400 });
    }

    const rl = guardRateLimit(req, vendor_id, 30, 60 * 1000);
    if (rl) return rl;

    const base44 = createClientFromRequest(req);

    // Idempotency: a retried create with the same client_order_id (double-
    // pressed Place Order, timeout + retry) returns the EXISTING order instead
    // of minting a duplicate. Checked before the cap so a retry never consumes
    // the vendor's daily order budget twice.
    const clientOrderId = String(client_order_id || '').trim();
    if (clientOrderId) {
      const existing = (await base44.asServiceRole.entities.Order.filter(
        { vendor_id, client_order_id: clientOrderId },
        '-created_date',
        1
      ))[0];
      if (existing) {
        return Response.json({ ok: true, order: existing, duplicate: true });
      }
    }

    // Per-vendor daily order-count cap — a cross-isolate backstop. The in-memory
    // guardRateLimit above is per-isolate; this entity-backed counter is shared
    // across all isolates. Applied to the customer (non-trusted) path only, so a
    // vendor's own authenticated POS/admin sales never hit the cap.
    if (trusted !== true) {
      const cap = await enforceDailyOrderCap(base44, vendor_id);
      if (cap.blocked) {
        return Response.json(
          { error: 'This store has reached its daily order limit. Please try again tomorrow.' },
          { status: 429 }
        );
      }
    }

    const [profiles, menuItems, categories, schedules, coupons, deliveryZones, platformSettings] = await Promise.all([
      base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id }),
      base44.asServiceRole.entities.MenuItem.filter({ vendor_id }),
      base44.asServiceRole.entities.Category.filter({ vendor_id }),
      base44.asServiceRole.entities.AvailabilitySchedule.filter({ vendor_id }),
      base44.asServiceRole.entities.Coupon.filter({ vendor_id }),
      base44.asServiceRole.entities.DeliveryZone.filter({ vendor_id }),
      base44.asServiceRole.entities.PlatformSettings.filter({ setting_key: 'main' }),
    ]);

    const profile = Array.isArray(profiles) ? profiles[0] : profiles;
    if (!profile) {
      return Response.json({ error: 'Store not found' }, { status: 404 });
    }

    let computed: any;
    let orderItems: any[];
    let subtotal: number, deliveryFee = 0, taxAmount = 0, packagingFee = 0, otherFees = 0;
    let discountAmount = 0, couponCode = '', total: number, tipAmount = 0;
    let tipPercent: number | null = null, tipType: string = 'none';
    let appliedCoupon: any = null;
    // The validated future instant a scheduled order is for (customer path).
    // Null = fulfil now. Derived server-side, never from the client's is_scheduled.
    let placedScheduledForMs: number | null = null;
    // The loyalty reward HOLD this order will spend. Applying a reward only
    // reserves the points (LoyaltyReservation + wallet reserved_points); they
    // are deducted here, once, when the order is really placed.
    let loyaltyClaim: any = null;
    // The authenticated customer who placed this order. Resolved from the
    // SESSION on the customer path only (see below) — never from the request
    // body, and never set for trusted POS/staff sales.
    let sessionUser: any = null;

    const useTrusted = trusted === true;

    // C6: a guest cannot fabricate a privileged channel (POS / kiosk / phone /
    // aggregator). Those skew counter/commission reporting, the token series and
    // kiosk-only code paths. Trusted POS/owner callers keep their channel.
    if (!useTrusted && ['pos', 'kiosk', 'phone', 'aggregator'].includes(canonicalSource)) {
      canonicalSource = 'web_menu';
    }

    if (useTrusted) {
      // Authenticate. Only the owning vendor or an admin may use trusted pricing.
      let user: any = null;
      try { user = await base44.auth.me(); } catch { user = null; }
      if (!user) {
        return Response.json({ error: 'Trusted order creation requires authentication' }, { status: 403 });
      }
      if (user.role !== 'admin' && user.id !== vendor_id) {
        return Response.json({ error: 'Not authorized to create orders for this store' }, { status: 403 });
      }
      // Trust the client-supplied line subtotals/totals (POS manual pricing),
      // but clamp every amount to currency precision. A caller that computed
      // tax in raw JS float (4.29 x 13% = 0.5577000000000001) must never
      // persist sub-cent tax/totals — round at the point of computation.
      const round2 = (n: any) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
      orderItems = items;
      subtotal = round2(Number(body.subtotal) || items.reduce((s: number, it: any) => s + (Number(it.subtotal) || 0), 0));
      taxAmount = round2(body.tax_amount);
      deliveryFee = round2(body.delivery_fee);
      packagingFee = round2(body.packaging_fee);
      otherFees = round2(body.other_fees);
      discountAmount = round2(body.discount_amount);
      couponCode = body.coupon_code || '';
      tipAmount = round2(Math.max(0, Number(tip) || 0));
      if (tipAmount > 0) tipType = 'fixed'; // POS-style flat tip stays a flat tip
      total = round2(Number(body.total_amount) || Math.max(0, subtotal + taxAmount + deliveryFee + packagingFee + otherFees - discountAmount + tipAmount));
    } else {
      // UNCLAIMED LISTING — browsable, never orderable. The owner has not
      // claimed the page, so no one can accept, pay or fulfil an order. The
      // menus disable every ordering control; this refuses the submission
      // itself, so a deep link or a stale cart cannot slip past the UI.
      if (profile.claim_status === 'unclaimed') {
        return Response.json(
          { error: "This restaurant hasn't claimed its page yet — online ordering is currently unavailable." },
          { status: 403 }
        );
      }
      // WHO PLACED THIS — derived from the session, never the request body.
      // A signed-in customer's order is bound to their own account here, which
      // is what makes it appear in their profile's order history; a guest stays
      // unattributed (customer_user_id null). The client's customer_user_id is
      // ignored outright: it could name anyone.
      try { sessionUser = await base44.auth.me(); } catch { sessionUser = null; }

      // Customer path: compute everything from stored prices. Ignore client money.
      // Gateway availability is enforced the same way: the admin controls which
      // customer payment gateways exist per market, and a crafted request must
      // not be able to pay through one that's unavailable — like a supplied price.
      const market = marketForCurrency(profile.vendor_currency);
      // platformSettings is the PlatformSettings filter result — take [0].
      if (!isCustomerPaymentMethodAvailable(
        platformSettings?.[0]?.payment_gateway_availability || null,
        payment_method || 'cash',
        market
      )) {
        return Response.json(
          { error: 'This payment method is not available for this store.' },
          { status: 400 }
        );
      }
      // ── STORE GATE (CLOSED / PAUSED) ──────────────────────────────────────
      // ONE guard for the whole customer path, BEFORE any Order row exists:
      // a delivery order is refused while the selling store is outside its
      // opening hours (its own timezone) or paused. A client-supplied
      // scheduled_for is validated here (future, inside lead/horizon and inside
      // an OPEN window), and is the instant the closure is judged at — so a
      // crafted future timestamp cannot open a closed store, and a genuine
      // advance order for later tonight is still allowed while closed now.
      // Item-level availability checks below are untouched; this is additional.
      const gate = evaluateStoreGate({
        profile,
        deliveryType: delivery_type || 'pickup',
        orderType: body.order_type || null,
        scheduledForMsRaw: scheduled_for || null,
      });
      if (!gate.ok) {
        return Response.json({ error: gate.error }, { status: gate.status || 400 });
      }
      // ── DELIVERY AREA GATE ────────────────────────────────────────────────
      // Judged before any Order row exists. Outside the delivery area:
      //   • delivery        → refused outright;
      //   • pickup/scheduled → allowed only when the method is prepaid, so the
      //     store is never asked to cook for a customer who then does not come.
      const areaLocation = await resolveCustomerAreaLocation(customer_address, delivery_location);
      if (areaLocation && !isWithinDeliveryZone(profile, areaLocation, deliveryZones)) {
        const fulfilment = String(delivery_type || body.order_type || 'pickup');
        if (fulfilment === 'delivery') {
          return Response.json(
            { error: "You're outside this restaurant's delivery area." },
            { status: 403 },
          );
        }
        if (!isPrepaidPaymentMethod(payment_method)) {
          return Response.json(
            { error: 'Outside our delivery area, pickup and scheduled orders must be paid in advance.' },
            { status: 403 },
          );
        }
      }

      placedScheduledForMs = gate.scheduled_for_ms;
      const scheduledForMs = gate.scheduled_for_ms;
      // Sales-tax rate: the vendor's tax authority decides it (PRA 8% on digital
      // payments, 16% on cash). A store with no authority keeps its own tax.
      const taxContext = await resolveVendorTaxRate(base44, vendor_id, profile, payment_method);

      computed = computeOrderTotals({
        profile, menuItems, categories, schedules, coupons, deliveryZones,
        taxRate: taxContext.rate,
        orderItems: items,
        deliveryType: delivery_type || 'pickup',
        deliveryLocation: delivery_location || null,
        scheduledForMs,
        nowMs: Date.now(),
        tip: tip || 0,
        tipRequest: { tip_type, tip_percent, tip_fixed },
        tipSettings: await loadTipSettings(base44, vendor_id, profile),
        couponCode: coupon_code || '',
      } as any);

      if (!computed.ok) {
        return Response.json({ error: 'Order could not be placed', errors: computed.errors }, { status: 400 });
      }
      orderItems = computed.lines;
      subtotal = computed.subtotal;
      deliveryFee = computed.deliveryFee;
      taxAmount = computed.taxAmount;
      packagingFee = computed.packagingFee;
      otherFees = computed.otherFees;
      discountAmount = computed.discountAmount;
      couponCode = computed.couponCode;
      tipAmount = computed.tip;
      tipPercent = computed.tipPercent;
      tipType = computed.tipType;
      total = computed.total;
      appliedCoupon = computed.coupon;

      // Loyalty reward discount — NEVER taken from the client. Applying the
      // reward only RESERVED its points; here the reservation is claimed (one
      // guarded reserved → committing transition, so it can never pay for two
      // orders) and the discount is recomputed from the STORED reward. The
      // caller's figure is accepted only if it matches the recomputed value
      // exactly — a tampered amount (e.g. the whole subtotal) is refused, not
      // clamped. The points are deducted further below, after the order row
      // exists, so an abandoned checkout never burns them.
      // ── KIOSK REDEMPTION: the scanned card is the credential ──
      // A kiosk has no customer login, so the member_code read off the card
      // identifies the wallet (possession of the card is the proof). Accepted
      // ONLY on the kiosk channel — the signed-in requirement of the web
      // checkout below is untouched. BOTH the barcode and the hold are
      // required, so neither alone can redeem.
      const kioskMemberCode = String((body as any)?.loyalty_member_code || '').trim();
      if (kioskMemberCode) {
        if (canonicalSource !== 'kiosk') {
          return Response.json(
            { error: 'Loyalty card redemption is only available at a kiosk.' },
            { status: 403 }
          );
        }
        const reservationId = String(loyalty_reservation_id || '').trim();
        if (!reservationId) {
          return Response.json(
            { error: 'Please scan the card and re-apply the reward.' },
            { status: 400 }
          );
        }
        const redemption = await claimPosRedemption(base44, {
          vendor_id,
          member_code: kioskMemberCode,
          reservation_id: reservationId,
          server_subtotal: subtotal,
        });
        if (!redemption.ok) {
          return Response.json({ error: redemption.error }, { status: redemption.status || 400 });
        }
        if (redemption.grant?.type === 'free_item') {
          const freeItem = redemption.free_item;
          if (!freeItem) {
            await revertClaim(base44, redemption.claim);
            return Response.json(
              { error: 'The free item on this reward is not available right now.' },
              { status: 400 }
            );
          }
          // Priced from the stored menu, added once at zero by the server.
          orderItems = [
            ...orderItems,
            {
              menu_item_id: freeItem.id,
              name: freeItem.name || '',
              quantity: 1,
              price: 0,
              subtotal: 0,
              variation: '',
              addons: [],
              customizations: [],
              section: 'general',
              item_status: 'pending',
              line_id: crypto.randomUUID(),
            } as any,
          ];
        } else if (redemption.grant?.type === 'free_delivery') {
          await revertClaim(base44, redemption.claim);
          return Response.json(
            { error: 'Delivery rewards only apply to delivery orders.' },
            { status: 400 }
          );
        } else {
          // Never more than what is left of the order after a coupon.
          const loyaltyDiscount = Math.min(redemption.value, Math.max(0, subtotal - discountAmount));
          discountAmount = roundMoney(discountAmount + loyaltyDiscount);
          const taxPct = Number(taxContext?.rate ?? profile?.vendor_tax?.percentage ?? 0) / 100;
          taxAmount = roundMoney(Math.max(0, subtotal - discountAmount) * taxPct);
          total = roundMoney(
            Math.max(0, subtotal + deliveryFee + taxAmount + packagingFee + otherFees - discountAmount)
          );
        }
        loyaltyClaim = redemption.claim;
      } else if (loyalty_reward_id || loyalty_discount_amount) {
        if (!loyalty_reward_id || typeof loyalty_reward_id !== 'string') {
          return Response.json(
            { error: 'A loyalty reward is required to apply a loyalty discount.' },
            { status: 400 }
          );
        }
        const reservationId = String(loyalty_reservation_id || '').trim();
        if (!reservationId) {
          return Response.json(
            { error: 'Please re-apply your loyalty reward and try again.' },
            { status: 400 }
          );
        }
        // Ownership comes from the session, never the request body.
        let loyaltyUser: any = null;
        try { loyaltyUser = await base44.auth.me(); } catch { loyaltyUser = null; }
        if (!loyaltyUser) {
          return Response.json({ error: 'Please sign in to use a loyalty reward.' }, { status: 401 });
        }

        // GROUP SCOPE: the reward catalog and the program live under the store's
        // pool (its admin-assigned restaurant group, else its own id), so a
        // reward defined once for the group is usable at every member. A
        // standalone store resolves to its own vendor_id — unchanged.
        const loyaltyScopeId = groupScopeId(profile || { vendor_id });
        const rewardRows = await base44.asServiceRole.entities.LoyaltyReward.filter({
          vendor_id: loyaltyScopeId, id: loyalty_reward_id,
        });
        const reward = (Array.isArray(rewardRows) ? rewardRows : [rewardRows]).filter(Boolean)[0] || null;

        // The hold must belong to the caller and be for this reward.
        const claim = await claimReservation(base44, {
          reservation_id: reservationId,
          vendor_id,
          customer_user_id: loyaltyUser.id,
        });
        if (!claim.ok) {
          return Response.json({ error: claim.error }, { status: claim.status || 400 });
        }
        if (claim.reservation.reward_id !== loyalty_reward_id) {
          await revertClaim(base44, claim.reservation);
          return Response.json(
            { error: 'This reward reservation is for a different reward. Please re-apply it.' },
            { status: 400 }
          );
        }

        // ── THE REWARD'S RULES AT COMMIT ──────────────────────────────────
        // tier_required (against the wallet's CURRENT tier), valid_until, the
        // usage cap and the minimum order are re-checked here, before the order
        // exists — a customer who dropped a tier, or a reward that was used up
        // or expired while the hold was open, can never be handed the discount.
        const walletRows = await base44.asServiceRole.entities.CustomerLoyalty.filter({
          id: claim.reservation.wallet_id,
        });
        const loyaltyWallet = (Array.isArray(walletRows) ? walletRows : []).filter(Boolean)[0] || null;
        // The group's program (else this store's own) — see loyaltyScopeId above.
        const programs = await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: loyaltyScopeId });
        // Grant rewards are priced from the STORED menu here, never from
        // anything the cart claimed: the free item's own price, and the
        // delivery fee this order really carries.
        const freeItemId = String(reward?.free_item_id || '').trim();
        const freeItem = freeItemId
          ? (Array.isArray(menuItems) ? menuItems : []).find(
              (m: any) => m?.id === freeItemId && m?.is_available !== false
            ) || null
          : null;
        const freeItemPrice = freeItem ? roundMoney(discountedBase(freeItem)) : 0;
        const rules = checkRewardEligibility({
          reward,
          serverSubtotal: subtotal,
          customerTier: loyaltyWallet?.current_tier,
          ladder: tierLadderFrom((Array.isArray(programs) ? programs : []).filter(Boolean)[0]),
          freeItemPrice,
          freeItemName: freeItem?.name || '',
          deliveryFee,
        });
        if (!rules.ok) {
          await revertClaim(base44, claim.reservation);
          return Response.json({ error: rules.error }, { status: rules.status || 400 });
        }

        // A grant (free item / free delivery) is applied by the SERVER alone —
        // there is no client amount to verify, and it never becomes a discount.
        const grant = rules.grant;
        let loyaltyDiscount = 0;
        if (!grant) {
          const verified = verifyLoyaltyDiscount({
            reward,
            serverSubtotal: subtotal,
            clientAmount: loyalty_discount_amount,
            nowMs: Date.now(),
          });
          if (!verified.ok) {
            // Released back to reserved: no points were deducted, so the customer
            // can fix their cart and place the order with the same hold.
            await revertClaim(base44, claim.reservation);
            return Response.json({ error: verified.error }, { status: verified.status || 400 });
          }
          // Never more than what is left of the order after a coupon.
          loyaltyDiscount = Math.min(verified.value, Math.max(0, subtotal - discountAmount));
        } else if (grant.type === 'free_delivery') {
          // Zero the delivery fee on the order itself — the fee is not charged,
          // and it is NOT also taken off as a discount.
          deliveryFee = 0;
        } else if (grant.type === 'free_item') {
          // Add the reward's item once, at zero, as its own line. Priced from the
          // stored menu above; the cart never supplies this line.
          orderItems = [
            ...orderItems,
            {
              menu_item_id: freeItem.id,
              name: freeItem.name || '',
              quantity: 1,
              price: 0,
              subtotal: 0,
              variation: '',
              addons: [],
              customizations: [],
              section: 'general',
              item_status: 'pending',
              line_id: crypto.randomUUID(),
            } as any,
          ];
        }

        discountAmount = roundMoney(discountAmount + loyaltyDiscount);
        // Recompute tax on the new discounted base.
        const taxPct = Number(taxContext?.rate ?? profile?.vendor_tax?.percentage ?? 0) / 100;
        taxAmount = roundMoney(Math.max(0, subtotal - discountAmount) * taxPct);
        total = roundMoney(
          Math.max(0, subtotal + deliveryFee + taxAmount + packagingFee + otherFees - discountAmount)
        );
        // Recompute a percentage tip on the new base (post-tax basis shifts with tax).
        if (tipType === 'percent' && tipPercent != null && tipPercent > 0) {
          tipAmount = roundMoney((subtotal - discountAmount) * (tipPercent / 100));
          total = roundMoney(total + tipAmount);
        }
        loyaltyClaim = claim.reservation;
      }
    }

    // order_type is the CANONICAL fulfilment field (see shared/fulfilment.ts):
    // the client sends its choice here (pickup / delivery / dine_in / counter /
    // kiosk) and every delivery/rider surface filters on order_type === 'delivery'.
    // It must NOT be re-derived from the client delivery_type (a mirror), or a
    // delivery order loses its rider assignment. The record's delivery_type is
    // written as fulfilmentOf(orderType) below, never from the client value.
    // (C6 fee-tamper guard — aligning PRICING to this same canonical field — is a
    // follow-up with its own test, not wired into fulfilment here.)
    const orderType = body.order_type || (delivery_type === 'delivery' ? 'delivery' : delivery_type === 'dine_in' ? 'dine_in' : 'pickup');
    // Mint the short, shared token + order number. A caller-supplied token
    // (e.g. a table order that already minted one client-side) is honoured.
    let finalToken = order_token || '';
    if (!finalToken) {
      try {
        // The token series is keyed on the LEGACY channel (P/K/T/O prefixes and
        // the per-channel OrderCounter) — the mirror, never the canonical value.
        const tk = await generateToken(base44, vendor_id, legacySourceFor(canonicalSource));
        finalToken = tk.full_token;
      } catch {
        // Non-fatal — fall back to a compact local id so creation never blocks.
        finalToken = `${legacySourceFor(canonicalSource)[0].toUpperCase()}${Date.now().toString().slice(-4)}`;
      }
    }
    const finalNumber = finalToken;
    // Customer path: the scheduled state comes from the VALIDATED timestamp, not
    // the client's is_scheduled flag — a body that omits it while sending a
    // future scheduled_for can no longer mint an immediate order against a
    // future slot. The trusted (vendor POS) path keeps its original behaviour.
    const scheduled = useTrusted
      ? (is_scheduled && scheduled_for)
      : (placedScheduledForMs ? (scheduled_for || new Date(placedScheduledForMs).toISOString()) : null);
    // C6: a guest/customer cannot dictate order status. Only the trusted POS
    // path may set it; a customer order's status is always derived server-side,
    // so a fake "delivered"/"confirmed" on an unpaid order can't count as
    // revenue or earn loyalty.
    let finalStatus: string = (useTrusted ? clientStatus : '') || (scheduled ? 'scheduled' : 'pending');
    // An order that will be charged through an online gateway (Stripe / PayPal)
    // is created in an awaiting-payment state: invisible to the vendor's board,
    // silent to the alert path and excluded from revenue until the payment
    // capture completes (confirm_stripe / capture_paypal), which promotes it to
    // a real order and fires everything then. Cash, card-on-delivery and
    // bank-transfer orders are legitimately unpaid on the board — never hidden.
    if (!useTrusted && isGatewayPaymentMethod(payment_method) && finalStatus !== 'cancelled') {
      finalStatus = AWAITING_STATUS;
    }

    const record: any = {
      vendor_id,
      // Session-derived on the customer path; trusted POS/staff sales carry no
      // customer identity (the staff member is recorded in staff_id/staff_name).
      customer_user_id: useTrusted ? null : (sessionUser?.id || null),
      order_number: finalNumber,
      order_token: finalToken,
      // MIRROR ONLY — derived from the canonical channel, never the
      // client-supplied legacy value (see shared/orderChannel.ts).
      order_source: legacySourceFor(canonicalSource),
      source: canonicalSource,
      aggregator_platform: aggregator_platform || null,
      referring_channel: referring_channel || null,
      table_id: table_id || null,
      table_number: table_number || null,
      // C6: staff attribution is a trusted-POS concept; a guest order can never
      // claim to have been rung in by a staff member.
      staff_id: useTrusted ? (staff_id || null) : null,
      staff_name: useTrusted ? (staff_name || null) : null,
      customer_name,
      customer_phone: customer_phone || '',
      customer_address: customer_address || '',
      customer_fcm_token: customer_fcm_token || null,
      client_order_id: clientOrderId || null,
      items: orderItems,
      subtotal,
      delivery_fee: deliveryFee,
      tax_amount: taxAmount,
      packaging_fee: packagingFee,
      other_fees: otherFees,
      discount_amount: discountAmount,
      coupon_code: couponCode,
      total_amount: total,
      tip_amount: tipAmount,
      tip_percent: tipPercent,
      tip_type: tipType,
      tip_refunded: 0,
      order_type: orderType,
      // MIRROR ONLY — derived from the canonical order_type, never the
      // client-supplied delivery_type (see shared/fulfilment.ts).
      delivery_type: fulfilmentOf(orderType),
      scheduled_for: scheduled || null,
      pickup_time: pickup_time || null,
      is_scheduled: !!scheduled,
      payment_method: payment_method || 'cash',
      // A customer-created (non-trusted) order ALWAYS starts pending. It flips to
      // 'paid' only via the server-side confirmOrderPayment / captureVendorPayPalOrder
      // verification — never from a client-supplied value, which would let a guest
      // mint a "paid" order with no payment. Only the trusted (vendor/admin POS) path
      // may carry forward a client payment_status (legitimate cash-on-close sales).
      //
      // A MANUAL pay-by-transfer order (bank transfer / Raast / JazzCash /
      // EasyPaisa) starts in 'awaiting_verification': the customer pays the
      // vendor's own bank or wallet, and only the vendor can confirm the money
      // arrived (verifyManualPayment). Until then it is visible on the board but
      // not workable and never kitchen-visible — see manualPayments.ts.
      //
      // PAYFAST starts in the same state: the customer is redirected to PayFast's
      // hosted page right after this order is created, and only its verified
      // callback (or the vendor) confirms the money. Starting 'pending' would put
      // an unpaid order on the board as workable if the customer never finishes.
      payment_status: useTrusted
        ? (payment_status || 'pending')
        : ((isManualTransferMethod(payment_method) || String(payment_method || '').toLowerCase() === 'payfast')
          ? AWAITING_VERIFICATION_STATUS
          : 'pending'),
      payment_reference: useTrusted ? (payment_reference || '') : '',
      notes: notes || '',
      delivery_location: delivery_location || null,
      status: finalStatus,
    };

    let order: any;
    try {
      order = await base44.asServiceRole.entities.Order.create(record);
    } catch (err) {
      // The order was never placed — hand the claim back so the customer's held
      // points are untouched and the same reservation can be used again.
      if (loyaltyClaim) await revertClaim(base44, loyaltyClaim);
      throw err;
    }

    // ── COMMIT THE LOYALTY HOLD ──────────────────────────────────────────
    // The order exists, so the held points are now really spent: ONE guarded
    // $inc moves them into points_redeemed, the redeemed LoyaltyTransaction is
    // written with this order_id, and the reservation becomes 'committed'. This
    // is the only place points leave a wallet.
    if (loyaltyClaim) {
      try {
        await commitReservation(base44, {
          reservation: loyaltyClaim,
          order_id: order.id,
          // The order's own server subtotal — the reward's minimum-order rule is
          // re-checked against this, not the frozen apply-time figure alone.
          server_subtotal: subtotal,
        });
      } catch (e) {
        // Non-fatal for the order (it is already placed and priced); the commit
        // gives the points back and returns the claim to 'reserved' itself.
      }
    }

    // Marketing KPI: "Orders placed weekly" — one emit per successfully
    // created order. Best-effort; analytics failures never block creation.
    try {
      base44.analytics.track({
        eventName: 'order_received',
        properties: { source: record.source, order_type: orderType },
      });
    } catch { /* analytics best-effort */ }

    // Increment coupon usage (best-effort; race-tolerant via $inc).
    if (!useTrusted && appliedCoupon && appliedCoupon.id) {
      try {
        await base44.asServiceRole.entities.Coupon.updateMany(
          { id: appliedCoupon.id },
          { $inc: { usage_count: 1 } } as any
        );
      } catch (e) { /* non-critical */ }
    }

    // Loyalty earning — customer (non-trusted) orders with a phone number.
    // POS/trusted sales are excluded (staff-rung subtotals). Best-effort:
    // loyalty failures never block order creation. Skipped for cancelled
    // client-status orders, and for awaiting-payment orders (an abandoned
    // checkout is not a sale — vendorPayment credits the points when the
    // capture completes).
    let loyalty: any = null;
    // C5: loyalty is earned when money is RECEIVED, never at order creation.
    // A non-trusted customer order is never 'paid' at creation (payment_status
    // is only set server-side on confirmation), so its points are credited by
    // the confirmation paths instead — gatewayCapture (prepaid), verifyManualPayment
    // (bank transfer / Raast / JazzCash / EasyPaisa / PayFast), cashManagement
    // (cash/card recorded at the counter) and manageRiderDelivery (COD collected).
    // This stops a cash/COD customer from farming points on orders they never pay.
    if (
      !useTrusted && customer_phone
      && record.payment_status === 'paid'
      && finalStatus !== 'cancelled'
    ) {
      try {
        loyalty = await creditOrderPoints(base44, {
          vendor_id,
          customer_phone,
          customer_user_id: sessionUser?.id || null,
          customer_name,
          subtotal,
          order_id: order.id,
          order_number: finalNumber,
        });
      } catch (e) { /* non-critical */ }
    }

    return Response.json({ ok: true, order, loyalty });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}