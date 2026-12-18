import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import {
  loadUberConfig, isUberConfigActive, uberApi, customerPath,
  requestUberQuote, applyDeliveryUpdate,
} from '../../shared/uberDirect.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import { fulfilmentOf } from '../../shared/fulfilment.ts';

// Uber Direct delivery-as-a-service — the vendor-facing control surface.
//
// Actions:
//   quote           — price a dropoff and store the quote (with its expiry)
//   bind_quote      — attach a stored quote record to an order (checkout use)
//   dispatch        — create the Uber delivery for an order. NEVER dispatches
//                     against an expired quote: a stale/absent quote triggers a
//                     fresh re-quote, and the difference vs what the customer
//                     was charged at confirmation is settled (auto-refunded
//                     when the fresh fee is lower, absorbed when higher).
//   cancel          — vendor-initiated Uber delivery cancellation
//   sync            — pull the live delivery state from Uber
//   resolve_failure — the one-tap failure resolutions: refund the delivery fee
//                     and switch the order to pickup, or refund the whole
//                     order and cancel. Both route through manageOrderIssue so
//                     refunds reconcile at Day End like any other refund.
//
// Payment timing is unchanged: the customer is charged at confirmation, as
// today. Dispatch happens later, against the already-collected money.

const round2 = (n: any) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action } = body || {};
    if (action === 'quote') return await doQuote(base44, user, body);
    if (action === 'bind_quote') return await doBindQuote(base44, user, body);
    if (action === 'dispatch') return await doDispatch(base44, user, body);
    if (action === 'cancel') return await doCancel(base44, user, body);
    if (action === 'sync') return await doSync(base44, user, body);
    if (action === 'resolve_failure') return await doResolveFailure(base44, user, body);
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}

// ── QUOTE ──────────────────────────────────────────────────────────────────
async function doQuote(base44: any, user: any, body: any) {
  const vendorId = body?.vendor_id || user.id;
  if (user.role !== 'admin' && user.id !== vendorId) {
    return Response.json({ error: 'Not authorized' }, { status: 403 });
  }
  const dropoffAddress = String(body?.dropoff_address || '').trim();
  if (!dropoffAddress) return Response.json({ error: 'dropoff_address is required' }, { status: 400 });

  const config = await loadUberConfig(base44, vendorId);
  if (!isUberConfigActive(config)) {
    return Response.json({ error: 'Uber Direct is not connected for this store' }, { status: 400 });
  }
  const pickupAddress = await getPickupAddress(base44, vendorId);
  const quote = await requestUberQuote(config, pickupAddress, dropoffAddress);

  // Store the quote as a quote-stage dispatch record so the (future) checkout
  // surface can bind it to an order and dispatch can validate its freshness.
  const dispatch = await base44.entities.DeliveryDispatch.create({
    vendor_id: vendorId,
    order_id: '',
    partner: 'uber_direct',
    status: 'quote_received',
    pickup_address: pickupAddress,
    dropoff_address: dropoffAddress,
    quote_amount: quote.fee,
    quote_expires_at: quote.expiresAt,
    external_quote_id: quote.quoteId,
    fee_currency: quote.currency,
  });

  return Response.json({ ok: true, action: 'quote', dispatch_id: dispatch.id, quote });
}

// ── BIND QUOTE ─────────────────────────────────────────────────────────────
async function doBindQuote(base44: any, user: any, body: any) {
  const { dispatch_id, order_id } = body || {};
  if (!dispatch_id || !order_id) {
    return Response.json({ error: 'dispatch_id and order_id are required' }, { status: 400 });
  }
  const dispatches = await base44.entities.DeliveryDispatch.filter({ id: dispatch_id }).catch(() => []);
  const dispatch = dispatches && dispatches.length ? dispatches[0] : null;
  if (!dispatch) return Response.json({ error: 'Quote not found' }, { status: 404 });
  if (user.role !== 'admin' && user.id !== dispatch.vendor_id) {
    return Response.json({ error: 'Not authorized' }, { status: 403 });
  }
  const orders = await base44.entities.Order.filter({ id: order_id }).catch(() => []);
  const order = orders && orders.length ? orders[0] : null;
  if (!order || (user.role !== 'admin' && order.vendor_id !== user.id)) {
    return Response.json({ error: 'Order not found' }, { status: 404 });
  }
  await base44.entities.DeliveryDispatch.update(dispatch_id, {
    order_id: order.id,
    order_number: order.order_number,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
  });
  return Response.json({ ok: true, action: 'bind_quote' });
}

// ── DISPATCH ───────────────────────────────────────────────────────────────
async function doDispatch(base44: any, user: any, body: any) {
  const { order_id } = body || {};
  if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });

  const order = await fetchOrder(base44, user, order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (order.status === 'cancelled') {
    return Response.json({ error: 'Cannot dispatch a cancelled order' }, { status: 400 });
  }
  const isDelivery = order.delivery_type === 'delivery' || order.order_type === 'delivery';
  if (!isDelivery) {
    return Response.json({ error: 'Order is not a delivery order' }, { status: 400 });
  }
  const dropoffAddress = String(order.customer_address || '').trim();
  if (!dropoffAddress) {
    return Response.json({ error: 'Order has no delivery address' }, { status: 400 });
  }

  const config = await loadUberConfig(base44, order.vendor_id);
  if (!isUberConfigActive(config)) {
    return Response.json({ error: 'Uber Direct is not connected — add your credentials in Delivery Management' }, { status: 400 });
  }

  const existing = await base44.entities.DeliveryDispatch.filter({
    order_id: order.id, partner: 'uber_direct',
  }).catch(() => []);
  let dispatch = existing && existing.length ? existing[0] : null;
  const nowMs = Date.now();

  // Quote freshness: only reuse a stored quote that has NOT expired. Anything
  // stale (or missing) gets a fresh re-quote before the delivery is created.
  let quote: any = null;
  let reQuoted = false;
  if (dispatch
    && dispatch.external_quote_id
    && dispatch.quote_expires_at
    && new Date(dispatch.quote_expires_at).getTime() > nowMs
    && ['quote_received', 'failed', 'cancelled'].includes(dispatch.status)) {
    quote = { quoteId: dispatch.external_quote_id, fee: Number(dispatch.quote_amount), currency: dispatch.fee_currency, expiresAt: dispatch.quote_expires_at };
  } else if (dispatch && !['quote_received', 'failed', 'cancelled'].includes(dispatch.status)) {
    return Response.json({ error: 'This order already has an active Uber dispatch' }, { status: 400 });
  }

  const pickupAddress = await getPickupAddress(base44, order.vendor_id);
  if (!quote) {
    quote = await requestUberQuote(config, pickupAddress, dropoffAddress);
    reQuoted = true;
  }

  // Settle the difference between the fresh quote and what the customer was
  // charged at confirmation. Customer overpaid → refund the difference through
  // the canonical refund path. Fresh fee is higher → the vendor absorbs it
  // (recorded on the dispatch; we never charge the customer more after the fact).
  const chargedFee = round2(order.delivery_fee);
  let refundedDelta = 0;
  let absorbedDelta = 0;
  let deltaRefundError: any = null;
  if (order.payment_status === 'paid' && chargedFee > 0) {
    if (round2(quote.fee) < chargedFee - 0.005) {
      const diff = round2(chargedFee - quote.fee);
      const res = await base44.functions.invoke('manageOrderIssue', {
        action: 'refund', order_id: order.id, kind: 'partial', customAmount: diff,
        reason: 'other',
        note: 'Uber Direct re-quote came in lower than the delivery fee paid at checkout — difference refunded automatically.',
      }).catch((e: any) => ({ error: e?.message || 'refund failed' }));
      if (res?.data?.ok) refundedDelta = diff;
      else deltaRefundError = res?.data?.error || res?.error || 'Could not refund the quote difference';
    } else if (round2(quote.fee) > chargedFee + 0.005) {
      absorbedDelta = round2(quote.fee - chargedFee);
    }
  }

  // Create the Uber delivery against the (fresh) quote.
  const isCod = ['cash', 'cod', 'cash_on_delivery', ''].includes(String(order.payment_method || 'cash').toLowerCase());
  const deliveryBody: any = {
    quote_id: quote.quoteId,
    pickup_address: JSON.stringify({
      street_address: [pickupAddress || ''],
      state: '', city: '', zip_code: '', country: '',
    }),
    pickup_name: order.vendor_store_name || 'Store',
    pickup_phone_number: stripPhone(order.vendor_phone) || '0000000000',
    dropoff_address: JSON.stringify({
      street_address: [dropoffAddress],
      state: '', city: '', zip_code: '', country: '',
    }),
    dropoff_name: order.customer_name,
    dropoff_phone_number: stripPhone(order.customer_phone) || '0000000000',
    manifest_items: (order.items || []).map((it: any) => ({
      name: it.name || 'Item',
      quantity: Number(it.quantity) || 1,
    })),
  };
  const vendorLoc = order.vendor_location || (await getVendorLocation(base44, order.vendor_id));
  if (vendorLoc?.lat != null && vendorLoc?.lng != null) {
    deliveryBody.pickup_latitude = Number(vendorLoc.lat);
    deliveryBody.pickup_longitude = Number(vendorLoc.lng);
  }
  if (order.delivery_location?.lat != null && order.delivery_location?.lng != null) {
    deliveryBody.dropoff_latitude = Number(order.delivery_location.lat);
    deliveryBody.dropoff_longitude = Number(order.delivery_location.lng);
  }
  if (isCod && order.payment_status !== 'paid') {
    // Cash order not yet paid: the courier collects the full order total.
    deliveryBody.cash_on_delivery = {
      enabled: true,
      collect: Math.round(round2(order.total_amount) * 100),
    };
  }

  let delivery: any;
  try {
    delivery = await uberApi(config, 'POST', `${customerPath(config)}/deliveries`, deliveryBody);
  } catch (e: any) {
    return Response.json({ error: `Uber dispatch failed: ${e?.message || 'unknown error'}`, re_quoted: reQuoted, delta_refund_error: deltaRefundError }, { status: 502 });
  }

  const nowIso = new Date().toISOString();
  const recordUpdates: any = {
    order_id: order.id,
    order_number: order.order_number,
    status: 'dispatched',
    external_delivery_id: delivery.id,
    external_quote_id: quote.quoteId,
    quote_expires_at: quote.expiresAt,
    quote_amount: round2(quote.fee),
    final_amount: round2(quote.fee),
    partner_fee: round2(quote.fee),
    fee_currency: quote.currency,
    tracking_url: delivery.tracking_url || null,
    pickup_address: pickupAddress,
    dropoff_address: dropoffAddress,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
    cash_on_delivery_amount: (isCod && order.payment_status !== 'paid') ? round2(order.total_amount) : 0,
    error_message: '',
    notes: [
      dispatch?.notes || '',
      refundedDelta ? `Re-quote refund to customer: ${refundedDelta.toFixed(2)}` : '',
      absorbedDelta ? `Re-quote higher than fee charged: vendor absorbs ${absorbedDelta.toFixed(2)}` : '',
    ].filter(Boolean).join(' · ') || null,
  };

  if (dispatch) {
    await base44.entities.DeliveryDispatch.update(dispatch.id, recordUpdates);
  } else {
    dispatch = await base44.entities.DeliveryDispatch.create({
      vendor_id: order.vendor_id,
      partner: 'uber_direct',
      ...recordUpdates,
    });
  }

  return Response.json({
    ok: true,
    action: 'dispatch',
    dispatch_id: dispatch.id,
    delivery_id: delivery.id,
    tracking_url: delivery.tracking_url || null,
    fee: round2(quote.fee),
    re_quoted: reQuoted,
    refunded_delta: refundedDelta,
    absorbed_delta: absorbedDelta,
    delta_refund_error: deltaRefundError || undefined,
  });
}

// ── CANCEL ──────────────────────────────────────────────────────────────────
async function doCancel(base44: any, user: any, body: any) {
  const { dispatch_id, reason } = body || {};
  const dispatch = await fetchDispatch(base44, user, dispatch_id);
  if (!dispatch) return Response.json({ error: 'Dispatch not found' }, { status: 404 });
  if (!dispatch.external_delivery_id) {
    return Response.json({ error: 'Dispatch has no active Uber delivery' }, { status: 400 });
  }

  const config = await loadUberConfig(base44, dispatch.vendor_id);
  if (!isUberConfigActive(config)) {
    return Response.json({ error: 'Uber Direct is not connected' }, { status: 400 });
  }

  let result: any = null;
  let cancellationFee = 0;
  try {
    result = await uberApi(config, 'POST', `${customerPath(config)}/deliveries/${dispatch.external_delivery_id}/cancel`, {
      reason: reason || 'vendor_requested',
    });
    if (result?.fee != null) cancellationFee = Math.round(Number(result.fee)) / 100;
  } catch (e: any) {
    return Response.json({ error: `Uber cancellation failed: ${e?.message || 'unknown error'}` }, { status: 502 });
  }

  await base44.entities.DeliveryDispatch.update(dispatch.id, {
    status: 'cancelled',
    partner_cancellation_fee: cancellationFee,
    fee_currency: result?.currency || dispatch.fee_currency,
    error_message: 'Cancelled by vendor',
  });
  return Response.json({ ok: true, action: 'cancel', cancellation_fee: cancellationFee });
}

// ── SYNC ────────────────────────────────────────────────────────────────────
async function doSync(base44: any, user: any, body: any) {
  const { dispatch_id } = body || {};
  const dispatch = await fetchDispatch(base44, user, dispatch_id);
  if (!dispatch) return Response.json({ error: 'Dispatch not found' }, { status: 404 });
  if (!dispatch.external_delivery_id) {
    return Response.json({ error: 'Dispatch has no active Uber delivery' }, { status: 400 });
  }
  const config = await loadUberConfig(base44, dispatch.vendor_id);
  if (!isUberConfigActive(config)) {
    return Response.json({ error: 'Uber Direct is not connected' }, { status: 400 });
  }
  const delivery = await uberApi(config, 'GET', `${customerPath(config)}/deliveries/${dispatch.external_delivery_id}`);
  const { applyDeliveryUpdate } = await import('../../shared/uberDirect.ts');
  const updates = await applyDeliveryUpdate(base44, dispatch, delivery);
  return Response.json({ ok: true, action: 'sync', updates });
}

// ── RESOLVE FAILURE ─────────────────────────────────────────────────────────
async function doResolveFailure(base44: any, user: any, body: any) {
  const { dispatch_id, resolution } = body || {};
  if (resolution !== 'fee_refund_pickup' && resolution !== 'refund_cancel') {
    return Response.json({ error: 'resolution must be fee_refund_pickup or refund_cancel' }, { status: 400 });
  }
  const dispatch = await fetchDispatch(base44, user, dispatch_id);
  if (!dispatch) return Response.json({ error: 'Dispatch not found' }, { status: 404 });
  if (dispatch.status !== 'failed' && dispatch.status !== 'cancelled') {
    return Response.json({ error: 'Only a failed dispatch can be resolved' }, { status: 400 });
  }
  if (dispatch.resolution && dispatch.resolution !== 'none') {
    return Response.json({ error: 'This failure has already been resolved' }, { status: 400 });
  }

  const orders = await base44.entities.Order.filter({ id: dispatch.order_id }).catch(() => []);
  const order = orders && orders.length ? orders[0] : null;
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

  const paid = order.payment_status === 'paid';
  let whatsappUrl: string | null = null;
  let mode: any = null;

  if (resolution === 'fee_refund_pickup') {
    // One tap: refund the delivery fee, switch the order to pickup, notify.
    if (paid && round2(order.delivery_fee) > 0) {
      const res = await base44.functions.invoke('manageOrderIssue', {
        action: 'refund', order_id: order.id, kind: 'partial',
        customAmount: round2(order.delivery_fee),
        reason: 'other',
        note: 'Uber Direct dispatch failed — delivery fee refunded, order switched to pickup.',
      });
      if (!res?.data?.ok) {
        return Response.json({ error: res?.data?.error || 'Refund failed' }, { status: 502 });
      }
      whatsappUrl = res.data.whatsappUrl || null;
      mode = res.data.mode;
    }
    // Back on the ready list (a cancelled order keeps its status — the writer
    // simply writes the pickup fields without touching it).
    await setOrderStatus({
      base44,
      order,
      toStatus: order.status === 'cancelled' ? null : 'ready',
      patch: { order_type: 'pickup', delivery_type: fulfilmentOf('pickup') },
      actor: { name: 'uber direct', type: 'partner' },
      reason: 'dispatch failed — switched to pickup',
      force: true,
    });
    await base44.entities.DeliveryDispatch.update(dispatch_id, { resolution: 'fee_refunded_pickup' });
    return Response.json({
      ok: true, action: 'resolve_failure', resolution: 'fee_refund_pickup',
      refunded: paid ? round2(order.delivery_fee) : 0, mode, whatsappUrl,
    });
  }

  // refund_cancel: refund the whole order and cancel it.
  if (paid) {
    const res = await base44.functions.invoke('manageOrderIssue', {
      action: 'refund', order_id: order.id, kind: 'full',
      reason: 'other',
      note: 'Uber Direct dispatch failed — order refunded and cancelled.',
    });
    if (!res?.data?.ok) {
      return Response.json({ error: res?.data?.error || 'Refund failed' }, { status: 502 });
    }
    whatsappUrl = res.data.whatsappUrl || null;
    mode = res.data.mode;
  }
  const cancelRes = await base44.functions.invoke('manageOrderIssue', {
    action: 'cancel', order_id: order.id, reason: 'other',
    note: 'Uber Direct dispatch failed', share_reason_with_customer: true,
  });
  if (!cancelRes?.data?.ok) {
    return Response.json({ error: cancelRes?.data?.error || 'Cancellation failed' }, { status: 502 });
  }
  // Prefer the refund's WhatsApp link; fall back to the cancellation's.
  whatsappUrl = whatsappUrl || cancelRes.data.whatsappUrl || null;
  await base44.entities.DeliveryDispatch.update(dispatch_id, { resolution: 'refunded_cancelled' });
  return Response.json({
    ok: true, action: 'resolve_failure', resolution: 'refunded_cancelled',
    refunded: paid ? round2(Number(order.total_amount) - Number(order.refund_total || 0)) : 0,
    mode, whatsappUrl,
  });
}

// ── helpers ──────────────────────────────────────────────────────────────────
async function fetchOrder(base44: any, user: any, orderId: string) {
  const orders = await base44.entities.Order.filter({ id: orderId }).catch(() => []);
  if (!orders || !orders.length) return null;
  const o = orders[0];
  if (o.vendor_id !== user.id && user.role !== 'admin') return null;
  return o;
}

async function fetchDispatch(base44: any, user: any, dispatchId: string) {
  if (!dispatchId) return null;
  const rows = await base44.entities.DeliveryDispatch.filter({ id: dispatchId }).catch(() => []);
  if (!rows || !rows.length) return null;
  const d = rows[0];
  if (d.vendor_id !== user.id && user.role !== 'admin') return null;
  return d;
}

async function getPickupAddress(base44: any, vendorId: string): Promise<string> {
  try {
    const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
    const p = profiles && profiles.length ? profiles[0] : null;
    return p?.vendor_location?.address || '';
  } catch {
    return '';
  }
}

async function getVendorLocation(base44: any, vendorId: string) {
  try {
    const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
    const p = profiles && profiles.length ? profiles[0] : null;
    return p?.vendor_location || null;
  } catch {
    return null;
  }
}

function stripPhone(phone: any): string {
  return String(phone || '').replace(/[^\d+]/g, '');
}