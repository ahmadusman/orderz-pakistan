import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import {
  CANCEL_REASONS, REFUND_REASONS, ISSUE_TYPES,
  resolveRefundMode, computePartialRefund,
} from '../../shared/orderIssues.ts';
import { getAccessToken, squareApi } from '../../shared/squareClient.ts';
import { clawbackOrderPoints } from '../../shared/loyaltyClawback.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import { reportCreditNoteToKpra } from '../../shared/kpraReporting.ts';
import {
  squareCheckoutAvailability, buildSquareRefundRequest,
} from '../../shared/squareCheckoutCore.ts';

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action } = body || {};
    if (action === 'cancel') return await doCancel(base44, user, body);
    if (action === 'refund') return await doRefund(base44, user, body);
    if (action === 'report_issue') return await doReportIssue(base44, user, body);
    if (action === 'resolve_issue') return await doResolveIssue(base44, user, body);
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}

// ── CANCEL ──────────────────────────────────────────────────────────────────
async function doCancel(base44: any, user: any, body: any) {
  const { order_id, reason, note, share_reason_with_customer = true } = body || {};
  if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });
  if (!reason || !CANCEL_REASONS.includes(reason)) {
    return Response.json({ error: 'A valid reason is required to cancel an order' }, { status: 400 });
  }

  const order = await fetchOrder(base44, user, order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (order.status === 'cancelled') {
    return Response.json({ error: 'Order is already cancelled' }, { status: 400 });
  }
  if (order.status === 'delivered') {
    return Response.json({ error: 'Cannot cancel a delivered order — use refund instead' }, { status: 400 });
  }

  // order.vendor_id is the authoritative tenant for every side effect (inventory,
  // rider float, cash, branding). An admin viewing as a vendor has
  // user.id !== order.vendor_id, so drive everything off the order's vendor_id.
  const vendorId = order.vendor_id;
  const vendor = await loadVendor(base44, vendorId, user);

  // ONE write through the canonical writer; the frozen cancellation record
  // rides the same update. This path runs its own loyalty/refund handling
  // below, so the writer's hooks stay off — nothing fires twice.
  await setOrderStatus({
    base44,
    order,
    toStatus: 'cancelled',
    patch: {
      cancellation: {
        reason,
        note: note || '',
        initiator: user.role === 'admin' ? 'admin' : 'vendor',
        cancelled_by_id: user.id,
        cancelled_by_name: user.full_name || vendor?.vendor_store_name || 'Staff',
        cancelled_at: new Date().toISOString(),
        share_reason_with_customer: !!share_reason_with_customer,
      },
    },
    actor: {
      id: user.id,
      name: user.full_name || vendor?.vendor_store_name || 'Staff',
      type: user.role === 'admin' ? 'admin' : 'vendor',
    },
    reason,
    force: true,
  });

  // Loyalty: an order that earned points gives them back, and points it spent
  // (a redemption on this order) come back with them. One shared reversal,
  // idempotent, so this cancel followed by a refund cannot claw back twice.
  // Best-effort: a loyalty failure never blocks the cancellation.
  await clawbackOrderPoints(base44, {
    order_id, order_number: order.order_number, reason: 'cancelled',
  }).catch(() => {});

  // Restore inventory (best-effort): increment stock for each item that maps to
  // a tracked InventoryItem. Failures here never block the cancellation.
  await restoreInventory(base44, vendorId, order.items).catch(() => {});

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
      riderAdjusted = await adjustRiderFloatForRefund(base44, vendorId, user, order, collectedOnCancel, 'Cancellation — return cash to customer').catch(() => false);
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
async function doRefund(base44: any, user: any, body: any) {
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

  const order = await fetchOrder(base44, user, order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (!['paid', 'partial'].includes(order.payment_status) && Number(order.refund_total) === 0) {
    return Response.json({ error: 'Refunds are only available on orders where money was collected' }, { status: 400 });
  }

  const vendorId = order.vendor_id;
  const vendor = await loadVendor(base44, vendorId, user);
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
    actor_id: user.id,
    actor_name: user.full_name || user.vendor_store_name || 'Staff',
    issued_at: issuedAt,
  };
  if (Array.isArray(breakdown.selectedItems)) {
    baseRefund.items = (order.items || [])
      .filter((i: any) => breakdown.selectedItems.includes(i.menu_item_id || i.name))
      .map((i: any) => ({ menu_item_id: i.menu_item_id, name: i.name, amount: Number(i.subtotal) || (Number(i.price) || 0) * (Number(i.quantity) || 0) }));
  }

  // CONNECTED mode — call the provider's refund API with the vendor's own
  // credentials. Stripe was removed; Square is the only connected provider.
  if (mode.mode === 'connected' && mode.provider === 'square') {
    // CONNECTED via Square — refund against the vendor's OWN Square account
    // with the payment_reference (the Square payment id stored at charge
    // time). The idempotency key is derived from the order + already-refunded
    // position, so a retry of the same attempt cannot refund twice.
    const svc = base44.asServiceRole;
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
          await base44.entities.Refund.create(baseRefund);
          return Response.json({ error: baseRefund.failure_message, refund_failed: true }, { status: 502 });
        }
        baseRefund.status = 'succeeded';
        baseRefund.provider_refund_id = refundRec.id;
      } catch (e: any) {
        console.error(`Square refund failed (order ${order_id}):`, e.message);
        baseRefund.status = 'failed';
        baseRefund.failure_message = e.message || 'Square refund failed';
        await base44.entities.Refund.create(baseRefund);
        return Response.json({ error: baseRefund.failure_message, refund_failed: true }, { status: 502 });
      }
    }
  } else {
    // RECORDED mode — the vendor performs the refund themselves. We log it as
    // succeeded (the record is that a refund was given/owed), but the UI states
    // plainly that the vendor must complete it in their provider or in cash.
    baseRefund.status = 'succeeded';
  }

  const refund = await base44.entities.Refund.create(baseRefund);

  // Update order refund totals (mirror of the append-only Refund records so
  // reporting surfaces can deduct without re-summing).
  const newRefundTotal = Math.round((alreadyRefunded + amount) * 100) / 100;
  // 'full' means everything COLLECTED was returned — on a short-collection
  // order that is the collected amount, not the order total.
  const refundStatus = newRefundTotal >= collected - 0.005 ? 'full' : 'partial';
  await base44.entities.Order.update(order_id, {
    refund_total: newRefundTotal,
    refund_status: refundStatus,
    payment_status: refundStatus === 'full' ? 'refunded' : order.payment_status,
    tip_refunded: Math.round((tipAlreadyRefunded + tipPortion) * 100) / 100,
  });

  // Loyalty: the same reversal the cancel path runs — an order's earned points
  // come off the wallet and its redeemed points come back, once. Idempotent, so
  // a refund after a cancel (or a re-fired refund) reverses nothing twice.
  // Best-effort: a loyalty failure never blocks the refund.
  await clawbackOrderPoints(base44, {
    order_id, order_number: order.order_number, reason: 'refunded',
  }).catch(() => {});

  // Cash / COD refunds move real cash: adjust the rider float if a rider holds
  // the cash, otherwise record a payout (cash leaving the till) back to the
  // customer.
  let cashMovementId = null;
  if (baseRefund.status === 'succeeded' && mode.destination === 'cash') {
    if (order.delivery_rider_id && isCashOrder(order)) {
      const moved = await adjustRiderFloatForRefund(base44, order.vendor_id, user, order, amount, `Refund — ${refundReason}`).catch(() => null);
      if (moved) cashMovementId = moved;
    } else {
      const mv = await recordCashRefundPayout(base44, order.vendor_id, user, order, amount, refundReason).catch(() => null);
      if (mv) cashMovementId = mv;
    }
    if (cashMovementId) {
      await base44.entities.Refund.update(refund.id, { cash_movement_id: cashMovementId });
    }
  }

  // KPRA (Khyber Pakhtunkhwa): refunding a sale KPRA already invoiced needs a
  // credit note at KPRA. Best-effort — a credit-note failure never blocks the
  // refund, and its number is derived from the refund id so it is never doubled.
  const kpraCreditNote = (order.tax_authority_used === 'kpra' && order.tax_invoice_number)
    ? await reportCreditNoteToKpra(base44, order, refund).catch(() => null)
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
    whatsappUrl: buildWhatsAppUrl(vendor, order, refundMessage(amount, vendor.vendor_currency, mode, refundReason, note, share_reason_with_customer)),
  });
}

// ── REPORT ISSUE ────────────────────────────────────────────────────────────
async function doReportIssue(base44: any, user: any, body: any) {
  const { order_id, type, note } = body || {};
  if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });
  if (!type || !ISSUE_TYPES.includes(type)) {
    return Response.json({ error: 'A valid issue type is required' }, { status: 400 });
  }
  if (!note || !note.trim()) {
    return Response.json({ error: 'A note describing the issue is required' }, { status: 400 });
  }
  const order = await fetchOrder(base44, user, order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

  const issue = await base44.entities.OrderIssue.create({
    vendor_id: order.vendor_id,
    order_id,
    order_number: order.order_number,
    type,
    note: note.trim(),
    actor_id: user.id,
    actor_name: user.full_name || user.vendor_store_name || 'Staff',
    created_at: new Date().toISOString(),
    is_resolved: false,
  });
  await base44.entities.Order.update(order_id, { has_issues: true });
  return Response.json({ ok: true, action: 'report_issue', issue });
}

// ── RESOLVE ISSUE ───────────────────────────────────────────────────────────
// Mark an issue resolved. The vendor (owner) or an admin only — the same
// authorisation model the other actions use.
async function doResolveIssue(base44: any, user: any, body: any) {
  const { issue_id, resolution_note } = body || {};
  if (!issue_id) return Response.json({ error: 'issue_id is required' }, { status: 400 });

  const issues = await base44.entities.OrderIssue.filter({ id: issue_id });
  if (!issues.length) return Response.json({ error: 'Issue not found' }, { status: 404 });
  const issue = issues[0];
  const isOwner = issue.vendor_id === user.id;
  const isAdmin = user.role === 'admin';
  if (!isOwner && !isAdmin) return Response.json({ error: 'Not authorised' }, { status: 403 });

  if (issue.is_resolved) return Response.json({ ok: true, action: 'resolve_issue', already_resolved: true });

  await base44.entities.OrderIssue.update(issue_id, {
    is_resolved: true,
    resolved_at: new Date().toISOString(),
    ...(resolution_note ? { resolution_note: String(resolution_note).trim() } : {}),
  });
  return Response.json({ ok: true, action: 'resolve_issue', issue_id });
}

// ── helpers ─────────────────────────────────────────────────────────────────
async function fetchOrder(base44: any, user: any, orderId: string) {
  let orders: any[] = [];
  // Fetch by id only — RLS already gates reads. Filtering by user.id breaks
  // admin-viewing-as-vendor (user.id !== order.vendor_id → false 404). Actions
  // are authorised by ownership/admin role below instead.
  try { orders = await base44.entities.Order.filter({ id: orderId }); } catch {}
  if (!orders.length) return null;
  const o = orders[0];
  const isOwner = o.vendor_id === user.id;
  const isAdmin = user.role === 'admin';
  if (!isOwner && !isAdmin) return null; // not authorised to act on this order
  return o;
}

function isCashOrder(order: any) {
  const pm = String(order?.payment_method || 'cash').toLowerCase();
  return pm === 'cash' || pm === 'cod' || pm === 'cash_on_delivery' || pm === '';
}

async function loadVendor(base44: any, vendorId: string, user: any) {
  // Resolve the order's actual vendor record. A vendor acting on their own
  // order is already `user` (no query needed); an admin viewing as a vendor
  // must load that vendor's record for payment methods, currency & store name.
  if (user && user.id === vendorId) return user;
  if (!vendorId) return null;
  try {
    const users = await base44.entities.User.filter({ id: vendorId });
    return users.length ? users[0] : null;
  } catch {
    return null;
  }
}

async function restoreInventory(base44: any, vendorId: string, items: any[]) {
  if (!Array.isArray(items) || items.length === 0) return;
  const ids = items.map((i) => i.menu_item_id).filter(Boolean);
  if (ids.length === 0) return;
  const inv = await base44.entities.InventoryItem.filter({ vendor_id: vendorId });
  for (const it of items) {
    if (!it.menu_item_id) continue;
    const match = inv.find((x: any) => x.menu_item_id === it.menu_item_id);
    if (match && typeof match.current_stock === 'number') {
      await base44.entities.InventoryItem.update(match.id, {
        current_stock: match.current_stock + (Number(it.quantity) || 0),
      });
    }
  }
}

// Reduce a rider's cash float by the refund amount (they return cash to the
// customer) and append an immutable rider_settlement movement. Returns the
// movement id, or null if no rider was applicable.
async function adjustRiderFloatForRefund(base44: any, vendorId: string, user: any, order: any, amount: number, note: string) {
  if (!order.delivery_rider_id) return null;
  const riders = await base44.entities.DeliveryRider.filter({ id: order.delivery_rider_id, vendor_id: vendorId });
  if (!riders.length) return null;
  const rider = riders[0];
  const newFloat = Math.max(0, (Number(rider.cash_in_hand) || 0) - amount);
  await base44.entities.DeliveryRider.update(rider.id, { cash_in_hand: newFloat });
  const mv = await base44.entities.CashMovement.create({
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
    actor_id: user.id,
    actor_name: user.full_name || 'Staff',
    business_day_start: new Date().toISOString(),
  });
  return mv.id;
}

// Record a cash refund to a customer as a payout movement against an open till
// session if one exists (reduces expected till cash), otherwise a floating
// payout with no till.
async function recordCashRefundPayout(base44: any, vendorId: string, user: any, order: any, amount: number, reason: string) {
  let tillId: string | null = null;
  let tillName: string | null = null;
  let sessionId: string | null = null;
  try {
    const sessions = await base44.entities.CashSession.filter({ vendor_id: vendorId, status: 'open' });
    if (sessions.length > 0) {
      const s = sessions[0];
      sessionId = s.id;
      tillId = s.till_id;
      tillName = s.till_name;
    }
  } catch {}
  const mv = await base44.entities.CashMovement.create({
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
    actor_id: user.id,
    actor_name: user.full_name || 'Staff',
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