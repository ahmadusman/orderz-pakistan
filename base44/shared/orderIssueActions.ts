// The ONE implementation of the sensitive order actions: cancel, refund,
// raise an issue, resolve an issue.
//
// They used to live inside manageOrderIssue (vendor-session auth only), which
// meant the POS till could not reach them without a second copy of the refund
// maths — money logic duplicated is money logic that drifts. So the behaviour
// was MOVED here verbatim and both entry points now call it:
//
//   • manageOrderIssue       — vendor session (dashboard / standalone app)
//   • managePOSTerminal      — terminal token + manager PIN (the till)
//
// Each caller proves authorisation its own way and passes a `resolveOrder`
// (or `resolveIssue`) that returns the record only when the caller may act on
// it; this module never decides WHO may act, only WHAT the action does. That
// keeps the two very different auth models out of the business logic while the
// side effects (loyalty, inventory, rider float, cash, tax credit notes) stay
// in exactly one place.
//
// RULES ARE UNCHANGED — this is an extraction, not a rules change.

import {
  CANCEL_REASONS, REFUND_REASONS, ISSUE_TYPES,
  resolveRefundMode, computePartialRefund,
} from './orderIssues.ts';
import { getAccessToken, squareApi } from './squareClient.ts';
import { releaseInHouseDispatch } from './riderMirror.ts';
import { clawbackOrderPoints } from './loyaltyClawback.ts';
import { setOrderStatus } from './orderStatusWriter.ts';
import { reportCreditNoteToKpra } from './kpraReporting.ts';
import { squareCheckoutAvailability, buildSquareRefundRequest } from './squareCheckoutCore.ts';

export type OrderActionActor = {
  id: string;
  name: string;
  /** 'vendor' | 'admin' | 'staff' — recorded on the cancellation/refund record. */
  role?: string;
};

export type OrderActionContext = {
  /** Entity client used for every read/write (user client or service role). */
  client: any;
  actor: OrderActionActor;
  /** Returns the order ONLY when the caller is allowed to act on it. */
  resolveOrder: (orderId: string) => Promise<any | null>;
  /** Returns the issue ONLY when the caller is allowed to resolve it. */
  resolveIssue?: (issueId: string) => Promise<any | null>;
  /**
   * The caller's own vendor record, when it already has one (a vendor session).
   * Saves a read and preserves the original behaviour where the acting vendor
   * WAS the vendor record. The till has no session, so it omits this and the
   * record is loaded from the order's vendor_id.
   */
  selfVendor?: any;
};

// ── CANCEL ──────────────────────────────────────────────────────────────────
export async function performCancel(
  { client, actor, resolveOrder, selfVendor }: OrderActionContext,
  body: any
): Promise<Response> {
  const { order_id, reason, note, share_reason_with_customer = true } = body || {};
  if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });
  if (!reason || !CANCEL_REASONS.includes(reason)) {
    return Response.json({ error: 'A valid reason is required to cancel an order' }, { status: 400 });
  }

  const order = await resolveOrder(order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (order.status === 'cancelled') {
    return Response.json({ error: 'Order is already cancelled' }, { status: 400 });
  }
  if (order.status === 'delivered') {
    return Response.json({ error: 'Cannot cancel a delivered order — use refund instead' }, { status: 400 });
  }

  // order.vendor_id is the authoritative tenant for every side effect (inventory,
  // rider float, cash, branding).
  const vendorId = order.vendor_id;
  const vendor = await loadVendor(client, vendorId, selfVendor);

  // ONE write through the canonical writer; the frozen cancellation record
  // rides the same update. This path runs its own loyalty/refund handling
  // below, so the writer's hooks stay off — nothing fires twice.
  await setOrderStatus({
    base44: client,
    order,
    toStatus: 'cancelled',
    patch: {
      cancellation: {
        reason,
        note: note || '',
        initiator: actor.role === 'admin' ? 'admin' : 'vendor',
        cancelled_by_id: actor.id,
        cancelled_by_name: actor.name || vendor?.vendor_store_name || 'Staff',
        cancelled_at: new Date().toISOString(),
        share_reason_with_customer: !!share_reason_with_customer,
      },
    },
    actor: {
      id: actor.id,
      name: actor.name || vendor?.vendor_store_name || 'Staff',
      type: actor.role === 'admin' ? 'admin' : 'vendor',
    },
    reason,
    force: true,
  });

  // Cancelling ends the rider assignment: live in-house dispatch cancelled,
  // rider released, the order's rider mirror emptied. The dispatch is the
  // source of truth for who has an order, so it is torn down with it.
  await releaseInHouseDispatch(client, {
    vendorId,
    orderId: order.id,
    reason: `Order cancelled — ${reason}`,
  }).catch(() => {});

  // Loyalty: an order that earned points gives them back, and points it spent
  // (a redemption on this order) come back with them. One shared reversal,
  // idempotent, so this cancel followed by a refund cannot claw back twice.
  await clawbackOrderPoints(client, {
    order_id, order_number: order.order_number, reason: 'cancelled',
  }).catch(() => {});

  // Restore inventory (best-effort): increment stock for each item that maps to
  // a tracked InventoryItem. Failures here never block the cancellation.
  await restoreInventory(client, vendorId, order.items).catch(() => {});

  // If a rider was assigned to a cash-on-delivery order, their cash float must
  // drop: they are expected to return the cash to the customer.
  let riderAdjusted = false;
  if (order.delivery_rider_id && isCashOrder(order)) {
    // Only what was actually collected can be owed back — a short COD
    // collection means the rider holds the collected amount, nothing more.
    const collectedOnCancel = Math.min(
      order.amount_paid != null ? Math.max(0, Number(order.amount_paid) || 0)
        : (order.payment_status === 'paid' ? Number(order.total_amount) || 0 : 0),
      Number(order.total_amount) || 0
    );
    if (collectedOnCancel > 0) {
      riderAdjusted = await adjustRiderFloatForRefund(client, vendorId, actor, order, collectedOnCancel, 'Cancellation — return cash to customer').catch(() => false);
    }
  }

  // If money was collected (fully or partially), the vendor must refund it —
  // flag this so the UI routes to the refund flow rather than leaving the
  // order in an ambiguous state.
  const requiresRefund = ['paid', 'partial'].includes(order.payment_status);

  return Response.json({
    ok: true,
    action: 'cancel',
    order_id,
    requiresRefund,
    riderAdjusted,
    whatsappUrl: buildWhatsAppUrl(vendor, order, cancellationMessage(reason, note, share_reason_with_customer)),
  });
}

// ── REFUND ──────────────────────────────────────────────────────────────────
export async function performRefund(
  { client, actor, resolveOrder, selfVendor }: OrderActionContext,
  body: any
): Promise<Response> {
  const { order_id, kind, reason, note, selectedItemIds, customAmount, share_reason_with_customer = true } = body || {};
  if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });
  // The primary refund path sends no reason — the vendor clicked one button
  // and confirmed. Default it server-side so a refund NEVER blocks on the
  // vendor filling a form; an invalid reason string defaults too rather
  // than erroring.
  const refundReason = (!reason || !REFUND_REASONS.includes(reason)) ? 'customer_requested' : reason;
  if (kind !== 'full' && kind !== 'partial') {
    return Response.json({ error: 'kind must be full or partial' }, { status: 400 });
  }

  const order = await resolveOrder(order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (!['paid', 'partial'].includes(order.payment_status) && Number(order.refund_total) === 0) {
    return Response.json({ error: 'Refunds are only available on orders where money was collected' }, { status: 400 });
  }

  const vendorId = order.vendor_id;
  const vendor = await loadVendor(client, vendorId, selfVendor);
  const mode = resolveRefundMode(order, vendor);
  const total = Number(order.total_amount) || 0;
  const alreadyRefunded = Number(order.refund_total) || 0;
  // Refunds cap at what was ACTUALLY COLLECTED (amount_paid), never at the
  // order total — a short COD order is refundable up to the cash that came in,
  // and never a cent more. Orders written before amount_paid existed read
  // through the legacy payment_status fallback (paid → the total).
  const collected = Math.min(
    order.amount_paid != null ? Math.max(0, Number(order.amount_paid) || 0)
      : (order.payment_status === 'paid' ? total : 0),
    total
  );
  const maxRefundable = Math.max(0, Math.round((collected - alreadyRefunded) * 100) / 100);
  if (maxRefundable <= 0) {
    return Response.json({ error: 'This order has already been fully refunded' }, { status: 400 });
  }

  // TIP: a full refund always returns the un-refunded tip as well; a partial
  // refund leaves the tip alone UNLESS staff explicitly ticked "also refund the
  // tip" (body.refund_tip). The tip portion is recorded separately
  // (Refund.tip_refund / Order.tip_refunded) so revenue can exclude the tip and
  // subtract only the restaurant-side part of refund_total.
  const tipTotal = Math.max(0, Number(order.tip_amount) || 0);
  const tipAlreadyRefunded = Math.min(Math.max(0, Number(order.tip_refunded) || 0), tipTotal);
  const tipRemaining = Math.round((tipTotal - tipAlreadyRefunded) * 100) / 100;
  let tipPortion = 0;
  if (kind === 'full') {
    tipPortion = tipRemaining; // the amount itself already includes it (see below)
  } else if (body?.refund_tip === true && tipRemaining > 0) {
    tipPortion = tipRemaining;
  }

  let breakdown;
  let isFull = false;
  if (kind === 'full') {
    breakdown = { amount: maxRefundable, itemRefund: maxRefundable, taxRefund: 0, deliveryFeeRefund: 0, isCustom: false, allSelected: true, maxRefundable };
    isFull = maxRefundable >= collected - alreadyRefunded; // i.e. this refund exhausts what was collected
  } else {
    breakdown = computePartialRefund(order, selectedItemIds || [], customAmount);
  }
  let amount = Math.round(breakdown.amount * 100) / 100;
  if (kind !== 'full' && tipPortion > 0) amount = Math.round((amount + tipPortion) * 100) / 100;
  // A refund can never exceed what was collected (the collected amount already
  // includes the tip the customer handed over).
  amount = Math.min(amount, maxRefundable);
  if (amount <= 0) return Response.json({ error: 'Refund amount must be greater than zero' }, { status: 400 });

  const issuedAt = new Date().toISOString();
  const baseRefund: any = {
    vendor_id: order.vendor_id,
    order_id,
    order_number: order.order_number,
    amount,
    mode: mode.mode,
    provider: mode.provider,
    destination: mode.destination,
    reason: refundReason,
    note: note || '',
    is_full: isFull,
    tax_refund: breakdown.taxRefund || 0,
    delivery_fee_refund: breakdown.deliveryFeeRefund || 0,
    tip_refund: tipPortion,
    status: 'pending',
    actor_id: actor.id,
    actor_name: actor.name || 'Staff',
    issued_at: issuedAt,
  };
  if (Array.isArray(breakdown.selectedItems)) {
    baseRefund.items = (order.items || [])
      .filter((i: any) => breakdown.selectedItems.includes(i.menu_item_id || i.name))
      .map((i: any) => ({ menu_item_id: i.menu_item_id, name: i.name, amount: Number(i.subtotal) || (Number(i.price) || 0) * (Number(i.quantity) || 0) }));
  }

  // CONNECTED mode — call the provider's refund API with the vendor's own
  // credentials. Square is the only connected provider.
  if (mode.mode === 'connected' && mode.provider === 'square') {
    // CONNECTED via Square — refund against the vendor's OWN Square account
    // with the payment_reference (the Square payment id stored at charge
    // time). The idempotency key is derived from the order + already-refunded
    // position, so a retry of the same attempt cannot refund twice.
    const svc = client;
    const integration = (await svc.entities.ThirdPartyIntegration.filter({
      vendor_id: vendorId, integration_type: 'square_pos',
    }))[0] || null;
    let accessToken: string | null = null;
    if (squareCheckoutAvailability(integration).available) {
      try { accessToken = await getAccessToken(svc, integration); } catch { accessToken = null; }
    }
    if (!accessToken) {
      baseRefund.mode = 'recorded';
      baseRefund.provider = 'none';
      baseRefund.status = 'succeeded';
      baseRefund.failure_message = 'No usable Square connection — recorded only; refund manually in the Square Dashboard.';
    } else {
      const profile = (await svc.entities.PublicVendorProfile.filter({ vendor_id: vendorId }))[0];
      const currency = profile?.vendor_currency || 'USD';
      const sqRequest = buildSquareRefundRequest(order, amount, currency, alreadyRefunded);
      try {
        const res = await squareApi(accessToken, '/v2/refunds', {
          method: 'POST',
          body: JSON.stringify(sqRequest),
        });
        const refundRec = res?.refund;
        if (!refundRec || !['COMPLETED', 'PENDING'].includes(refundRec.status)) {
          baseRefund.status = 'failed';
          baseRefund.failure_message = refundRec?.status
            ? `Square refund did not complete (status: ${refundRec.status})`
            : 'Square returned no refund record';
          await client.entities.Refund.create(baseRefund);
          return Response.json({ error: baseRefund.failure_message, refund_failed: true }, { status: 502 });
        }
        baseRefund.status = 'succeeded';
        baseRefund.provider_refund_id = refundRec.id;
      } catch (e: any) {
        console.error(`Square refund failed (order ${order_id}):`, e.message);
        baseRefund.status = 'failed';
        baseRefund.failure_message = e.message || 'Square refund failed';
        await client.entities.Refund.create(baseRefund);
        return Response.json({ error: baseRefund.failure_message, refund_failed: true }, { status: 502 });
      }
    }
  } else {
    // RECORDED mode — the vendor performs the refund themselves. We log it as
    // succeeded (the record is that a refund was given/owed), but the UI states
    // plainly that the vendor must complete it in their provider or in cash.
    baseRefund.status = 'succeeded';
  }

  const refund = await client.entities.Refund.create(baseRefund);

  // Update order refund totals (mirror of the append-only Refund records so
  // reporting surfaces can deduct without re-summing).
  const newRefundTotal = Math.round((alreadyRefunded + amount) * 100) / 100;
  // 'full' means everything COLLECTED was returned — on a short-collection
  // order that is the collected amount, not the order total.
  const refundStatus = newRefundTotal >= collected - 0.005 ? 'full' : 'partial';
  await client.entities.Order.update(order_id, {
    refund_total: newRefundTotal,
    refund_status: refundStatus,
    payment_status: refundStatus === 'full' ? 'refunded' : order.payment_status,
    tip_refunded: Math.round((tipAlreadyRefunded + tipPortion) * 100) / 100,
  });

  // Loyalty: the same reversal the cancel path runs — an order's earned points
  // come off the wallet and its redeemed points come back, once. Idempotent, so
  // a refund after a cancel (or a re-fired refund) reverses nothing twice.
  await clawbackOrderPoints(client, {
    order_id, order_number: order.order_number, reason: 'refunded',
  }).catch(() => {});

  // Cash / COD refunds move real cash: adjust the rider float if a rider holds
  // the cash, otherwise record a payout (cash leaving the till) back to the
  // customer.
  let cashMovementId = null;
  if (baseRefund.status === 'succeeded' && mode.destination === 'cash') {
    if (order.delivery_rider_id && isCashOrder(order)) {
      const moved = await adjustRiderFloatForRefund(client, order.vendor_id, actor, order, amount, `Refund — ${refundReason}`).catch(() => null);
      if (moved) cashMovementId = moved;
    } else {
      const mv = await recordCashRefundPayout(client, order.vendor_id, actor, order, amount, refundReason).catch(() => null);
      if (mv) cashMovementId = mv;
    }
    if (cashMovementId) {
      await client.entities.Refund.update(refund.id, { cash_movement_id: cashMovementId });
    }
  }

  // KPRA (Khyber Pakhtunkhwa): refunding a sale KPRA already invoiced needs a
  // credit note at KPRA. Best-effort — a credit-note failure never blocks the
  // refund, and its number is derived from the refund id so it is never doubled.
  const kpraCreditNote = (order.tax_authority_used === 'kpra' && order.tax_invoice_number)
    ? await reportCreditNoteToKpra(client, order, refund).catch(() => null)
    : null;

  return Response.json({
    ok: true,
    action: 'refund',
    refund,
    kpra_credit_note: kpraCreditNote,
    new_refund_total: newRefundTotal,
    refund_status: refundStatus,
    mode: baseRefund.mode,
    destination: baseRefund.destination,
    amount,
    whatsappUrl: buildWhatsAppUrl(vendor, order, refundMessage(amount, vendor.vendor_currency, mode, refundReason, note, share_reason_with_customer)),
  });
}

// ── REPORT ISSUE ────────────────────────────────────────────────────────────
export async function reportOrderIssue(
  { client, actor, resolveOrder }: OrderActionContext,
  body: any
): Promise<Response> {
  const { order_id, type, note } = body || {};
  if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });
  if (!type || !ISSUE_TYPES.includes(type)) {
    return Response.json({ error: 'A valid issue type is required' }, { status: 400 });
  }
  if (!note || !note.trim()) {
    return Response.json({ error: 'A note describing the issue is required' }, { status: 400 });
  }
  const order = await resolveOrder(order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

  const issue = await client.entities.OrderIssue.create({
    vendor_id: order.vendor_id,
    order_id,
    order_number: order.order_number,
    type,
    note: note.trim(),
    actor_id: actor.id,
    actor_name: actor.name || 'Staff',
    created_at: new Date().toISOString(),
    is_resolved: false,
  });
  await client.entities.Order.update(order_id, { has_issues: true });
  return Response.json({ ok: true, action: 'report_issue', issue });
}

// ── RESOLVE ISSUE ───────────────────────────────────────────────────────────
export async function resolveOrderIssue(
  { client, resolveIssue }: OrderActionContext,
  body: any
): Promise<Response> {
  const { issue_id, resolution_note } = body || {};
  if (!issue_id) return Response.json({ error: 'issue_id is required' }, { status: 400 });
  if (!resolveIssue) return Response.json({ error: 'Not authorised' }, { status: 403 });

  const issue = await resolveIssue(issue_id);
  if (!issue) return Response.json({ error: 'Issue not found' }, { status: 404 });
  if (issue.is_resolved) return Response.json({ ok: true, action: 'resolve_issue', already_resolved: true });

  await client.entities.OrderIssue.update(issue_id, {
    is_resolved: true,
    resolved_at: new Date().toISOString(),
    ...(resolution_note ? { resolution_note: String(resolution_note).trim() } : {}),
  });
  return Response.json({ ok: true, action: 'resolve_issue', issue_id });
}

// ── helpers ─────────────────────────────────────────────────────────────────
export function isCashOrder(order: any) {
  const pm = String(order?.payment_method || 'cash').toLowerCase();
  return pm === 'cash' || pm === 'cod' || pm === 'cash_on_delivery' || pm === '';
}

async function loadVendor(client: any, vendorId: string, selfVendor?: any) {
  if (!vendorId) return null;
  if (selfVendor && selfVendor.id === vendorId) return selfVendor;
  try {
    const users = await client.entities.User.filter({ id: vendorId });
    return users.length ? users[0] : null;
  } catch {
    return null;
  }
}

async function restoreInventory(client: any, vendorId: string, items: any[]) {
  if (!Array.isArray(items) || items.length === 0) return;
  const ids = items.map((i) => i.menu_item_id).filter(Boolean);
  if (ids.length === 0) return;
  const inv = await client.entities.InventoryItem.filter({ vendor_id: vendorId });
  for (const it of items) {
    if (!it.menu_item_id) continue;
    const match = inv.find((x: any) => x.menu_item_id === it.menu_item_id);
    if (match && typeof match.current_stock === 'number') {
      await client.entities.InventoryItem.update(match.id, {
        current_stock: match.current_stock + (Number(it.quantity) || 0),
      });
    }
  }
}

// Reduce a rider's cash float by the refund amount (they return cash to the
// customer) and append an immutable rider_settlement movement. Returns the
// movement id, or null if no rider was applicable.
async function adjustRiderFloatForRefund(client: any, vendorId: string, actor: OrderActionActor, order: any, amount: number, note: string) {
  if (!order.delivery_rider_id) return null;
  const riders = await client.entities.DeliveryRider.filter({ id: order.delivery_rider_id, vendor_id: vendorId });
  if (!riders.length) return null;
  const rider = riders[0];
  const newFloat = Math.max(0, (Number(rider.cash_in_hand) || 0) - amount);
  await client.entities.DeliveryRider.update(rider.id, { cash_in_hand: newFloat });
  const mv = await client.entities.CashMovement.create({
    vendor_id: vendorId,
    till_id: null,
    till_name: null,
    type: 'rider_settlement',
    direction: 'out',
    amount,
    order_id: order.id,
    rider_id: rider.id,
    rider_name: rider.name,
    note,
    actor_id: actor.id,
    actor_name: actor.name || 'Staff',
    business_day_start: new Date().toISOString(),
  });
  return mv.id;
}

// Record a cash refund to a customer as a payout movement against an open till
// session if one exists (reduces expected till cash), otherwise a floating
// payout with no till.
async function recordCashRefundPayout(client: any, vendorId: string, actor: OrderActionActor, order: any, amount: number, reason: string) {
  let tillId: string | null = null;
  let tillName: string | null = null;
  let sessionId: string | null = null;
  try {
    const sessions = await client.entities.CashSession.filter({ vendor_id: vendorId, status: 'open' });
    if (sessions.length > 0) {
      const s = sessions[0];
      sessionId = s.id;
      tillId = s.till_id;
      tillName = s.till_name;
    }
  } catch {}
  const mv = await client.entities.CashMovement.create({
    vendor_id: vendorId,
    session_id: sessionId,
    till_id: tillId,
    till_name: tillName,
    type: 'payout',
    direction: 'out',
    amount,
    order_id: order.id,
    category: 'refund',
    note: `Cash refund to customer — ${reason}`,
    actor_id: actor.id,
    actor_name: actor.name || 'Staff',
    business_day_start: new Date().toISOString(),
  });
  return mv.id;
}

function cancellationMessage(reason: string, note: string, share: boolean) {
  let m = `Your order has been cancelled.`;
  if (share) m += ` Reason: ${reason.replace(/_/g, ' ')}.`;
  if (note) m += ` ${note}`;
  return m;
}

function refundMessage(amount: number, currency: string, mode: any, reason: string, note: string, share: boolean) {
  let m = `A refund of ${currency || ''} ${Number(amount).toFixed(2)} has been ${mode.mode === 'connected' ? 'issued to your original payment method' : 'arranged'}.`;
  if (mode.destination === 'card') m += ` Card refunds typically take 3-10 business days to appear, depending on your bank.`;
  if (share) m += ` Reason: ${reason.replace(/_/g, ' ')}.`;
  if (note) m += ` ${note}`;
  return m;
}

function buildWhatsAppUrl(vendor: any, order: any, text: string) {
  if (!order?.customer_phone) return null;
  const phone = String(order.customer_phone).replace(/\D/g, '');
  if (!phone) return null;
  const header = `${vendor?.vendor_store_name || 'Order Update'} — Order #${order.order_number}\n\n`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(header + text)}`;
}