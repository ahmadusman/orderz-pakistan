/**
 * Square ONLINE card payments — charges a vendor's OWN Square account for the
 * server-computed total of an ALREADY-CREATED OrderFlow order.
 *
 * action:
 *   "config"  → public-safe browser config (application id + location +
 *               environment) for the Square Web Payments SDK. Proves the
 *               connection still works BEFORE Square is offered at checkout,
 *               so an expired or revoked vendor never sees the option.
 *   "charge"  → charges the vendor's Square account with a browser-tokenised
 *               card ("cnon:…" — card data never reaches OrderFlow), verifies
 *               the result and releases the order to the kitchen.
 *
 * Vendor isolation: the charge always runs with the token resolved from the
 * integration row keyed by the ORDER'S vendor_id (same resolution as
 * squareOrderSync) — a caller can only ever charge the account of the vendor
 * who owns the order.
 */
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { secrets } from 'base44:runtime';
import { guardRateLimit } from '../../shared/rateLimit.ts';
import { isGatewayEnabledForVendor } from '../../shared/paymentGateways.ts';
import { getAccessToken, getSquareEnv, squareApi } from '../../shared/squareClient.ts';
import {
  chargeGuard, buildChargeRequest, chargeAttempt, verifySquareCharge,
  squareCheckoutAvailability,
} from '../../shared/squareCheckoutCore.ts';
import { awaitingTransition } from '../../shared/awaitingPayment.ts';
import { promoteOrderPaid } from '../../shared/gatewayCapture.ts';

function cancelledOrderResponse() {
  return Response.json(
    { error: 'This order was cancelled because payment was not completed in time. Please place a new order.' },
    { status: 409 }
  );
}

// "config" — public-safe config for the Square Web Payments SDK. No token ever
// leaves the server; the application id is Square's own public identifier.
async function config(req: Request, base44: any, body: any) {
  const vendor_id = body?.vendor_id;
  if (!vendor_id || typeof vendor_id !== 'string') {
    return Response.json({ error: 'vendor_id is required' }, { status: 400 });
  }
  const rl = guardRateLimit(req, vendor_id, 60, 60 * 1000);
  if (rl) return rl;

  if (!(await isGatewayEnabledForVendor(base44, vendor_id, 'square'))) {
    return Response.json({ square_available: false, reason: 'unavailable' });
  }
  // Vendor-level enablement: the admin makes Square AVAILABLE (registry);
  // the vendor must have turned it ON on their own profile.
  const profile = (await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id }))[0];
  if (!profile?.vendor_payment_methods?.square?.enabled) {
    return Response.json({ square_available: false, reason: 'unavailable' });
  }
  const integration = (await base44.asServiceRole.entities.ThirdPartyIntegration.filter({
    vendor_id, integration_type: 'square_pos',
  }))[0] || null;
  const shape = squareCheckoutAvailability(integration);
  if (!shape.available) {
    return Response.json({ square_available: false, reason: shape.reason });
  }
  // Expired or revoked: prove the token still works by running it through the
  // refresh path (getAccessToken throws on a revoked refresh token). A vendor
  // in that state must NEVER be offered Square at checkout.
  try {
    await getAccessToken(base44, integration);
  } catch (e) {
    console.error(`Square checkout config: connection unusable for vendor ${vendor_id}:`, (e as Error).message);
    return Response.json({ square_available: false, reason: 'connection_expired' });
  }
  const { isSandbox } = getSquareEnv();
  return Response.json({
    square_available: true,
    application_id: secrets.get('SQUARE_CLIENT_ID'),
    location_id: integration.credentials.location_id,
    environment: isSandbox ? 'sandbox' : 'production',
  });
}

// "charge" — charge the order total with a browser-tokenised card.
async function charge(req: Request, base44: any, body: any) {
  const { vendor_id, order_id, token } = body || {};
  if (!vendor_id || typeof vendor_id !== 'string' || !order_id || !token) {
    return Response.json({ error: 'vendor_id, order_id and token are required' }, { status: 400 });
  }
  const rl = guardRateLimit(req, vendor_id, 30, 60 * 1000);
  if (rl) return rl;

  const svc = base44.asServiceRole;
  if (!(await isGatewayEnabledForVendor(base44, vendor_id, 'square'))) {
    return Response.json({ error: 'Card payments are currently unavailable for this store' }, { status: 400 });
  }

  const order = await svc.entities.Order.get(order_id).catch(() => null);
  if (!order || order.vendor_id !== vendor_id) {
    return Response.json({ error: 'Order not found' }, { status: 404 });
  }
  const guard = chargeGuard(order);
  if (guard.ok === 'already_paid') return Response.json({ ok: true, order, already_paid: true });
  if (guard.ok === 'cancelled') return cancelledOrderResponse();
  if (guard.ok !== 'charge') return Response.json({ error: guard.error }, { status: 400 });

  // Resolve the token from the ORDER OWNER's connection — the same
  // filter(vendor_id + square_pos) squareOrderSync uses. The caller cannot
  // redirect the charge into another vendor's Square account.
  const integration = (await svc.entities.ThirdPartyIntegration.filter({
    vendor_id: order.vendor_id, integration_type: 'square_pos',
  }))[0] || null;
  const shape = squareCheckoutAvailability(integration);
  if (!shape.available) {
    return Response.json({ error: 'Card payments are not available for this store' }, { status: 400 });
  }
  let accessToken: string;
  try {
    accessToken = await getAccessToken(svc, integration);
  } catch (e) {
    console.error(`Square charge: unusable connection for vendor ${order.vendor_id} (order ${order_id}):`, (e as Error).message);
    return Response.json({ error: 'Card payments are temporarily unavailable for this store' }, { status: 400 });
  }

  const profile = (await svc.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id }))[0];
  // Same vendor-enablement gate as config: an order pointing at a store
  // whose Square option is off must never be chargeable.
  if (!profile?.vendor_payment_methods?.square?.enabled) {
    return Response.json({ error: 'Card payments are not available for this store' }, { status: 400 });
  }
  const currency = profile?.vendor_currency || 'USD';
  // Attempt number: 1 for a first charge. On a RETRY after an EVALUATED
  // decline, the failure reason records the NEXT attempt number, so the retry
  // mints a FRESH Square idempotency key (replaying the original key would
  // return Square's stored FAILED payment forever). A plain double-submit —
  // no failure recorded — keeps the SAME key: Square answers with the
  // original payment and a second charge is impossible.
  const attempt = chargeAttempt(order);
  const request = buildChargeRequest(order, integration, currency, attempt);
  request.source_id = String(token); // browser-tokenised card — never raw card data

  let payment: any;
  try {
    payment = await squareApi(accessToken, '/v2/payments', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  } catch (e: any) {
    // The REAL Square error (declined card, invalid token, …) is logged
    // server-side; the order is NOT released. When Square actually EVALUATED
    // the charge (HTTP response present) the money did not move and it never
    // will on this attempt: mark the order's payment FAILED so no surface can
    // mistake it for an unpaid cash order, and record the NEXT attempt
    // number for the retry's fresh idempotency key. Transport-level errors
    // (no HTTP status — connection drop, timeout) stay untouched: Square's
    // state is UNKNOWN, so a retry replays the SAME key — if the first charge
    // actually completed, Square returns the ORIGINAL payment and the order
    // reconciles to paid, never a second charge.
    console.error(`Square charge failed (order ${order_id}):`, JSON.stringify({
      code: e.code, status: e.status, message: e.message,
    }));
    if (e?.status) {
      await svc.entities.Order.update(order_id, {
        payment_status: 'failed',
        payment_failure_reason: `card payment declined (attempt ${attempt + 1})`,
      }).catch(() => {});
      return Response.json(
        { error: e.message || 'Card payment failed', failure_kind: 'declined' },
        { status: 400 }
      );
    }
    return Response.json(
      { error: e.message || 'Card payment failed', failure_kind: 'unreachable' },
      { status: 400 }
    );
  }

  const check = verifySquareCharge(payment, request.amount_money.amount);
  if (!check.ok) {
    console.error(`Square charge verification failed (order ${order_id}):`, check.error);
    const completedAnyway = payment?.payment?.status === 'COMPLETED';
    // Square responded: the order is NOT paid, whatever the detail — mark it
    // failed so no surface can mistake it for an unpaid cash order.
    await svc.entities.Order.update(order_id, { payment_status: 'failed' }).catch(() => {});
    if (!completedAnyway) {
      // Square evaluated and did not complete: money did not move — also
      // record the NEXT attempt number for the retry's fresh key.
      await svc.entities.Order.update(order_id, {
        payment_failure_reason: `card payment declined (attempt ${attempt + 1})`,
      }).catch(() => {});
    }
    // A COMPLETED payment that failed verification (amount mismatch) may have
    // moved money: never invite a retry with a fresh key. The failure reason
    // stays empty, so any retry replays the SAME key and Square dedupes it.
    return Response.json(
      { error: check.error, failure_kind: completedAnyway ? 'unclear' : 'declined' },
      { status: 400 }
    );
  }

  // Success: mark paid, store the Square payment id as the refund key, release
  // the order to the kitchen (status promote + alert + loyalty, once).
  const trans = awaitingTransition(order);
  if (trans && 'cancelled' in trans) return cancelledOrderResponse();
  // promoteOrderPaid needs the FULL client (it reads base44.asServiceRole
  // itself). Passing the service-role client threw AFTER the card was charged,
  // leaving a paid customer's order stuck unreleased.
  const promo = await promoteOrderPaid(base44, order, { payment_reference: check.paymentId });
  return Response.json({ ok: true, order: promo.order, square_payment_id: check.paymentId });
}

export default async function(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { action } = body || {};
    const base44 = createClientFromRequest(req);
    if (action === 'config') return config(req, base44, body);
    if (action === 'charge') return charge(req, base44, body);
    return Response.json({ error: 'Unknown or missing action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}