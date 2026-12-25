import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { GATED_STATUSES, isAggregatorOrder, isDeliveryOrder, riderGate } from '../../shared/orderStatusGate.ts';
import { releaseInHouseDispatch } from '../../shared/riderMirror.ts';
import { awaitingPaymentStatusGate } from '../../shared/awaitingPayment.ts';
import { failedPaymentWorkGate } from '../../shared/cardPending.ts';
import { customerCancelFailedGate } from '../../shared/customerCancelGate.ts';
import { switchPaymentMethodGate } from '../../shared/switchPaymentGate.ts';
import { manualVerificationWorkGate } from '../../shared/manualPayments.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import { enqueueStatusUpdate } from '../../shared/whatsappOutbox.ts';
import { fulfilmentOf, isDeliveryFulfilment } from '../../shared/fulfilment.ts';

// The ONE gated entry for order status changes. Every writer that can move an
// order to a gated status (out_for_delivery / delivered) routes through
// set_status: a self-fulfilled delivery with no rider on record is blocked
// here (block at out_for_delivery, backstop at delivered), and the 409
// response carries everything the inline resolution dialog needs — rider
// roster, Uber Direct availability, the order's fee/payment state.
//
// switch_to_pickup is the resolution that needs no rider: the order returns to
// the counter as a pickup. When the fee was already collected the caller
// refunds it first through the central refund workflow (manageOrderIssue) —
// money never moves in this function.

const ALLOWED_STATUSES = [
  'scheduled', 'pending', 'confirmed', 'preparing', 'ready',
  'out_for_delivery', 'delivered', 'cancelled',
];

// Queue the automatic WhatsApp status update for the customer. STRICTLY
// best-effort: it can never throw, block, or fail the status change that
// triggered it. Idempotent at the queue level (one row per order + status), so
// calling it here is safe even if a downstream writer also enqueues — the
// second call is a no-op. Added here directly because the deployed
// orderStatusWriter.setOrderStatus does not enqueue on its own.
async function queueWhatsAppUpdate(base44: any, order: any, status: string) {
  try {
    await enqueueStatusUpdate({ base44, order: { ...(order || {}), status }, status });
  } catch (e) {
    console.error('updateOrderStatus: WhatsApp enqueue failed:', (e as Error).message);
  }
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action } = body || {};
    if (action === 'set_status') return await setStatus(base44, user, body);
    if (action === 'switch_to_pickup') return await switchToPickup(base44, user, body);
    if (action === 'customer_cancel') return await customerCancel(base44, user, body);
    if (action === 'switch_payment_method') return await switchPaymentMethod(base44, user, body);
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}

async function fetchOrder(base44: any, user: any, orderId: string) {
  // id-only fetch — RLS gates reads; ownership/admin checked here so an admin
  // viewing as a vendor can still act (same pattern as manageOrderIssue).
  let orders: any[] = [];
  try { orders = await base44.entities.Order.filter({ id: orderId }); } catch {}
  if (!orders.length) return null;
  const o = orders[0];
  if (o.vendor_id !== user.id && user.role !== 'admin') return null;
  return o;
}

async function setStatus(base44: any, user: any, body: any) {
  const { order_id, status } = body || {};
  if (!order_id || !status) {
    return Response.json({ error: 'order_id and status are required' }, { status: 400 });
  }
  if (!ALLOWED_STATUSES.includes(status)) {
    return Response.json({ error: 'Unknown status' }, { status: 400 });
  }
  const order = await fetchOrder(base44, user, order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (order.status === status) {
    return Response.json({ ok: true, unchanged: true, status, order });
  }

  // ── Awaiting-payment gate (only → cancelled, unpaid, with a reason) ──
  const cancellationIn = body?.cancellation || null;
  const awaitingGate = awaitingPaymentStatusGate(order, status, cancellationIn?.reason);
  if (awaitingGate) return Response.json(awaitingGate, { status: 409 });

  // ── Failed-payment work gate (any forward move of a declined order) ──
  // Cancelling stays allowed; the acknowledgement flows clear payment_status
  // to 'pending' first, so they pass. Any other writer hitting set_status on
  // a failed order gets a 409 instead of cooking an unpaid order.
  const failedGate = failedPaymentWorkGate(order, status);
  if (failedGate) return Response.json(failedGate, { status: 409 });

  // ── Manual-transfer gate (bank transfer / Raast / JazzCash / EasyPaisa) ──
  // A customer's transfer is verified by the vendor in Pending Payments. Until
  // then the order may not be accepted or advanced — only cancelled.
  const manualGate = manualVerificationWorkGate(order, status);
  if (manualGate) return Response.json(manualGate, { status: 409 });

  // ── Rider gate (block at out_for_delivery, backstop at delivered) ──
  // The roster is only needed for the two gated statuses of a self-fulfilled
  // delivery: the gate passes on a live in-house DISPATCH (the source of
  // truth) or on an order rider field that still resolves to an ACTIVE rider.
  const needsRiderCheck = GATED_STATUSES.includes(status)
    && isDeliveryOrder(order) && !isAggregatorOrder(order);
  let riders: any[] = [];
  if (needsRiderCheck) {
    try {
      riders = await base44.entities.DeliveryRider.filter({ vendor_id: order.vendor_id });
    } catch { riders = []; }
  }
  let dispatches: any[] = [];
  try { dispatches = await base44.entities.DeliveryDispatch.filter({ order_id: order.id }); } catch {}
  const activeRiderIds = new Set(
    (riders || []).filter((r: any) => r.is_active !== false).map((r: any) => r.id)
  );
  const gate = riderGate(order, status, dispatches, activeRiderIds);
  if (gate) {
    // Everything the inline resolution dialog needs, so no writer has to
    // re-query before offering a way out.
    riders = (riders || [])
      .filter((r: any) => r.is_active !== false)
      .map((r: any) => ({ id: r.id, name: r.name, phone: r.phone, vehicle_type: r.vehicle_type }));
    let uberDirectAvailable = false;
    try {
      const cfgs = await base44.entities.DeliveryPartnerConfig.filter({ vendor_id: order.vendor_id, partner: 'uber_direct' });
      uberDirectAvailable = !!cfgs.find((c: any) => c.is_active);
    } catch { uberDirectAvailable = false; }
    return Response.json({
      error: 'This delivery needs a rider on record before it can go out or be marked delivered.',
      code: 'rider_required',
      target_status: status,
      order: {
        id: order.id,
        vendor_id: order.vendor_id,
        order_number: order.order_number,
        status: order.status,
        order_type: order.order_type,
        delivery_fee: Number(order.delivery_fee) || 0,
        total_amount: order.total_amount,
        payment_status: order.payment_status,
        payment_method: order.payment_method,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        customer_address: order.customer_address,
      },
      riders,
      uber_direct_available: uberDirectAvailable,
    }, { status: 409 });
  }

  // Frozen cancellation record, written in the same update as the status.
  // Actor and time are stamped server-side; set once, never overwritten.
  let cancellation: any = null;
  if (status === 'cancelled' && cancellationIn?.reason && !order.cancellation) {
    cancellation = {
      reason: String(cancellationIn.reason),
      note: cancellationIn.note ? String(cancellationIn.note) : '',
      initiator: (user.role === 'admin' && order.vendor_id !== user.id) ? 'admin' : 'vendor',
      cancelled_by_id: user.id,
      cancelled_by_name: user.full_name || user.vendor_store_name || 'Vendor',
      cancelled_at: new Date().toISOString(),
      share_reason_with_customer: cancellationIn.share_reason_with_customer !== false,
    };
  }
  // ONE write, through the canonical writer: the frozen cancellation record
  // rides the same update as the status, and the transition hooks (table
  // release, loyalty clawback, Uber auto-dispatch) fire from there — once.
  const { order: updated } = await setOrderStatus({
    base44,
    order,
    toStatus: status,
    patch: cancellation ? { cancellation } : {},
    actor: {
      id: user.id,
      name: user.full_name || user.vendor_store_name || 'Vendor',
      type: (user.role === 'admin' && order.vendor_id !== user.id) ? 'admin' : 'vendor',
    },
    reason: cancellation?.reason || '',
    sideEffects: true,
    // A vendor may still cancel a delivered order from the board, as before.
    force: true,
  });

  // Automatic customer WhatsApp update for this status change. Best-effort and
  // idempotent — see queueWhatsAppUpdate. ('cancelled' is simply not in the
  // vendor's notify list, so it queues nothing.)
  await queueWhatsAppUpdate(base44, updated || order, status);

  // Cancelling ends any rider assignment: the live in-house dispatch is
  // cancelled, the rider goes back to 'available' and the order's rider
  // mirror is emptied — the dispatch is the source of truth.
  if (status === 'cancelled') {
    await releaseInHouseDispatch(base44, {
      vendorId: order.vendor_id,
      orderId: order.id,
      reason: cancellation?.reason ? `Order cancelled — ${cancellation.reason}` : 'Order cancelled',
    }).catch(() => {});
  }

  return Response.json({ ok: true, order_id: order.id, status, order: updated });
}

// ── Customer cancel of a failed-payment order ────────────────────────────────
// The customer's end of the failed-payment loop: their order history shows a
// red failed panel; one press resolves the order server-side (cancelled, with
// a frozen customer-initiated cancellation record) and the red card leaves the
// vendor's board without staff touching anything. Ownership, payment-status
// and money boundaries live in customerCancelFailedGate — only the customer's
// OWN, unpaid, genuinely-failed order passes.
async function customerCancel(base44: any, user: any, body: any) {
  const { order_id } = body || {};
  if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });

  // Customer RLS cannot read Order (vendor+admin read), so the fetch runs as
  // service role and ownership is enforced by the gate below.
  const order = await base44.asServiceRole.entities.Order.get(order_id).catch(() => null);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

  // Idempotent: a second press (or a stale tab) resolves ok-unchanged — no
  // second cancellation record is written.
  if (order.status === 'cancelled') {
    return Response.json({ ok: true, unchanged: true, status: 'cancelled' });
  }

  const gate = customerCancelFailedGate(order, user);
  if (gate) return Response.json(gate, { status: 409 });

  const cancellation = {
    reason: 'payment_failed',
    note: 'Cancelled by the customer after the card payment failed.',
    initiator: 'customer',
    cancelled_by_id: user.id,
    cancelled_by_name: user.full_name || 'Customer',
    cancelled_at: new Date().toISOString(),
    share_reason_with_customer: true,
  };
  // The customer cancelling their own failed order reverses its loyalty too
  // (an earlier payment attempt may have credited it) — the writer's cancel
  // hook, fired once, exactly as before.
  const { order: updated } = await setOrderStatus({
    base44,
    order,
    toStatus: 'cancelled',
    patch: { cancellation },
    actor: { id: user.id, name: user.full_name || 'Customer', type: 'customer' },
    reason: cancellation.reason,
    sideEffects: true,
    force: true,
  });

  return Response.json({ ok: true, order_id: order.id, status: 'cancelled', order: updated });
}

// "switch_payment_method" — the customer's "Pay another way" action on the
// failed-payment panel. The SAME order continues under a method the vendor
// enables; amounts, items and status are untouched and the failure reason is
// cleared. Money and ownership boundaries live in switchPaymentMethodGate —
// only the customer's OWN, unpaid, genuinely-failed order passes, and only to
// a vendor-enabled non-capture method (Square itself stays on Try Again).
async function switchPaymentMethod(base44: any, user: any, body: any) {
  const { order_id, payment_method } = body || {};
  if (!order_id || !payment_method) {
    return Response.json({ error: 'order_id and payment_method are required' }, { status: 400 });
  }
  // Customer RLS cannot read Order (vendor+admin read), so the fetch runs as
  // service role and ownership is enforced by the gate below.
  const order = await base44.asServiceRole.entities.Order.get(order_id).catch(() => null);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  const profile = (await base44.asServiceRole.entities.PublicVendorProfile
    .filter({ vendor_id: order.vendor_id }))[0] || null;
  const gate = switchPaymentMethodGate(order, user, payment_method, profile);
  if (gate) return Response.json(gate, { status: 409 });
  const updated = await base44.entities.Order.update(order.id, {
    payment_method,
    payment_status: 'pending',
    payment_failure_reason: null,
  });
  return Response.json({ ok: true, order_id: order.id, order: updated });
}

async function switchToPickup(base44: any, user: any, body: any) {
  const { order_id } = body || {};
  if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });
  const order = await fetchOrder(base44, user, order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (!isDeliveryFulfilment(order)) {
    return Response.json({ error: 'Order is not a delivery order' }, { status: 400 });
  }

  const fee = Number(order.delivery_fee) || 0;
  const paid = order.payment_status === 'paid';
  // order_type is canonical; the mirror follows it.
  const patch: any = { order_type: 'pickup', delivery_type: fulfilmentOf('pickup') };
  if (fee > 0) {
    patch.delivery_fee = 0;
    if (!paid) {
      // Nothing was collected — the fee simply won't be charged at pickup.
      patch.total_amount = Math.max(0, Math.round(((Number(order.total_amount) || 0) - fee) * 100) / 100);
    }
    // Paid orders: the fee refund is issued by the caller through the central
    // refund workflow (manageOrderIssue) BEFORE this action — money never
    // moves in this function.
  }
  
  const { order: updated } = await setOrderStatus({
    base44,
    order,
    toStatus: 'ready',
    patch,
    actor: {
      id: user.id,
      name: user.full_name || user.vendor_store_name || 'Vendor',
      type: (user.role === 'admin' && order.vendor_id !== user.id) ? 'admin' : 'vendor',
    },
    reason: 'switched to pickup',
    force: true,
  });

  // The order moved to 'ready' — queue that customer update too (best-effort).
  await queueWhatsAppUpdate(base44, updated || order, 'ready');

  // The order is no longer a delivery: end the rider assignment with it —
  // dispatch cancelled, rider released, mirror emptied.
  await releaseInHouseDispatch(base44, {
    vendorId: order.vendor_id,
    orderId: order.id,
    reason: 'Order switched to pickup',
  }).catch(() => {});

  return Response.json({
    ok: true,
    order_id: order.id,
    delivery_fee_refunded: paid ? fee : 0,
    delivery_fee_removed: paid ? 0 : fee,
    order: updated,
  });
}