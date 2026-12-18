import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  auditEntry,
  appendAudit,
  statusAfterManualVerification,
} from '../../shared/manualPayments.ts';
import { creditLoyaltyOnCapture } from '../../shared/gatewayCapture.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';

// PAYFAST CALLBACK — the ONLY place a PayFast order becomes paid.
//
// This endpoint is PUBLIC (PayFast has no Base44 session). That is exactly why
// nothing here is trusted until it is verified:
//
//   1. The basket id is the order id we minted at checkout — an order we created.
//   2. Authenticity is proved with the VENDOR'S OWN Secured Key, which never
//      leaves the server: PayFast's signature must equal SHA-256 of
//      "<basket_id>|<secured_key>". Without the key a caller cannot forge it, so
//      an anonymous request can neither pay nor fail an order.
//   3. A request with no signature is treated as the customer's browser coming
//      back from the hosted page: it is redirected to the order status page and
//      changes nothing. The browser can never mark an order paid.
//
// Everything returns 200 — PayFast only needs an ack, and a non-2xx makes it
// retry. Rejection reasons are logged and returned in the body instead.

const PAYFAST_SUCCESS_CODES = ['000', '00'];

function str(value: any): string {
  return value == null ? '' : String(value).trim();
}

// PayFast posts both shapes across its docs/versions; accept either casing.
function pick(payload: any, keys: string[]): string {
  for (const key of keys) {
    const value = str(payload?.[key]);
    if (value) return value;
  }
  return '';
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sameSignature(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const url = new URL(req.url);

    const query: any = {};
    url.searchParams.forEach((value, key) => { query[key] = value; });

    let body: any = {};
    if (req.method === 'POST') {
      const contentType = (req.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        body = await req.json().catch(() => ({}));
      } else {
        const form = await req.formData().catch(() => null);
        if (form) form.forEach((value, key) => { body[key] = typeof value === 'string' ? value : ''; });
      }
    }

    const payload = { ...query, ...(body || {}) };

    const basketId = pick(payload, ['basket_id', 'BASKET_ID', 'basketId', 'order_id', 'order']);
    const errCode = pick(payload, ['err_code', 'ERR_CODE', 'errCode', 'error_code']);
    const errMsg = pick(payload, ['err_msg', 'ERR_MSG', 'errMsg', 'errorDescription']);
    const transactionId = pick(payload, ['transaction_id', 'TRANSACTION_ID', 'transactionId', 'gateway_reference']);
    const amountRaw = pick(payload, ['amount', 'AMOUNT', 'TXNAMT']);
    const signature = pick(payload, ['signature', 'SIGNATURE']);

    // The customer's browser returning from the hosted page (our SUCCESS_URL /
    // FAILURE_URL). No signature, nothing to verify — send them to their order.
    if (!signature && !transactionId && !errCode) {
      const target = basketId
        ? `${url.origin}/OrderStatus?order=${encodeURIComponent(basketId)}`
        : `${url.origin}/`;
      return Response.redirect(target, 302);
    }

    if (!basketId) {
      console.warn('[payfastCallback] ignored: no basket_id', { errCode, transactionId });
      return Response.json({ ok: false, error: 'no basket_id' });
    }

    const order = await base44.asServiceRole.entities.Order
      .get(basketId)
      .catch(() => null);
    if (!order) {
      console.warn('[payfastCallback] ignored: unknown basket_id', { basketId });
      return Response.json({ ok: false, error: 'order not found' });
    }

    // The vendor's Secured Key — server-side only, the proof of authenticity.
    const creds = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: order.vendor_id });
    const securedKey = str(creds?.[0]?.payfast_secured_key);
    if (!securedKey) {
      console.error('[payfastCallback] vendor has no PayFast secured key', { vendor_id: order.vendor_id, order_id: order.id });
      return Response.json({ ok: false, error: 'payfast not configured' });
    }

    // PayFast documents SHA-256 of "basket_id|secured_key". The concatenation
    // without the separator is accepted too, so a formatting difference in the
    // gateway's response cannot reject a real payment.
    const [piped, plain] = await Promise.all([
      sha256Hex(`${basketId}|${securedKey}`),
      sha256Hex(`${basketId}${securedKey}`),
    ]);
    const signatureOk = sameSignature(piped, signature.toLowerCase()) ||
      sameSignature(plain, signature.toLowerCase());

    if (!signatureOk) {
      console.error('[payfastCallback] SIGNATURE MISMATCH — request ignored', {
        order_id: order.id,
        vendor_id: order.vendor_id,
        errCode,
        transactionId,
        signature: signature.slice(0, 12),
      });
      return Response.json({ ok: false, error: 'invalid signature' });
    }

    // IDEMPOTENCY: PayFast redelivers until it gets a 2xx. A paid order is final —
    // never reprocessed, never double-credited, never re-alerted.
    if (str(order.payment_status) === 'paid') {
      return Response.json({
        ok: true,
        duplicate: true,
        order_id: order.id,
        transaction_id: str(order.payment_reference) || transactionId,
      });
    }

    const nowIso = new Date().toISOString();
    const total = Number(order.total_amount) || 0;
    const isSuccess = PAYFAST_SUCCESS_CODES.includes(errCode);

    if (!isSuccess) {
      // Declined / failed. 'failed' already keeps this order off the kitchen and
      // unworkable until staff acknowledge or cancel it — never silently accepted.
      const reason = `PayFast ${errCode || 'error'}${errMsg ? `: ${errMsg}` : ''}`;
      await base44.asServiceRole.entities.Order.update(order.id, {
        payment_status: 'failed',
        payment_failure_reason: reason,
        payment_verification: {
          action: 'rejected',
          by_id: '',
          by_name: 'PayFast',
          at: nowIso,
          reason,
        },
        payment_audit: appendAudit(order.payment_audit, auditEntry({
          action: 'rejected',
          actor_id: '',
          actor_name: 'PayFast',
          actor_role: 'system',
          amount: total,
          method: 'payfast',
          note: reason,
        })),
      });
      console.log('[payfastCallback] payment failed', { order_id: order.id, errCode, errMsg });
      return Response.json({ ok: true, order_id: order.id, payment_status: 'failed', err_code: errCode });
    }

    // Paid. The gateway's own amount is the honest figure collected.
    const gatewayAmount = Number(amountRaw.replace(/[^0-9.-]/g, '')) || 0;
    const paidAmount = gatewayAmount > 0 ? gatewayAmount : total;
    const underpaid = paidAmount + 0.01 < total;
    const nextStatus = statusAfterManualVerification(order);

    // Verified signature → paid + on the board in ONE write through the
    // canonical writer (an order is never paid but unworkable).
    const { order: updated } = await setOrderStatus({
      base44: base44.asServiceRole,
      order,
      toStatus: nextStatus || null,
      actor: { name: 'PayFast', type: 'partner' },
      reason: `PayFast transaction ${transactionId || basketId}`,
      force: true,
      patch: {
        payment_status: underpaid ? 'partial' : 'paid',
        amount_paid: paidAmount,
        payment_reference: transactionId || str(order.payment_reference) || basketId,
        payment_failure_reason: null,
        payment_verification: {
          action: 'verified',
          by_id: '',
          by_name: 'PayFast',
          at: nowIso,
          reason: `PayFast transaction ${transactionId || basketId}`,
        },
        payment_audit: appendAudit(order.payment_audit, auditEntry({
          action: 'verified',
          actor_id: '',
          actor_name: 'PayFast',
          actor_role: 'system',
          amount: paidAmount,
          method: 'payfast',
          note: `err_code ${errCode} · transaction ${transactionId || basketId}${underpaid ? ` · underpaid (order total ${total.toFixed(2)})` : ''}`,
        })),
      },
    });

    if (!underpaid) {
      // Points are earned when the money is real, not when the order is placed.
      await creditLoyaltyOnCapture(base44, updated).catch(() => {});
    }

    // Tell the customer their order is confirmed.
    try {
      const notify = base44.asServiceRole.functions?.invoke
        ? base44.asServiceRole.functions.invoke.bind(base44.asServiceRole.functions)
        : base44.functions.invoke.bind(base44.functions);
      await notify('sendCustomerStatusNotification', { order_id: order.id, status: updated?.status || order.status });
    } catch { /* the ack to PayFast must never wait on a notification */ }

    console.log('[payfastCallback] payment confirmed', {
      order_id: order.id,
      transaction_id: transactionId,
      amount: paidAmount,
      underpaid,
    });

    return Response.json({
      ok: true,
      order_id: order.id,
      payment_status: underpaid ? 'partial' : 'paid',
      transaction_id: transactionId,
    });
  } catch (error) {
    // Still 200: a 500 makes PayFast retry a callback we could not parse, and the
    // money is already at the gateway — the vendor can confirm it in Pending
    // Payments. The failure is logged loudly instead.
    console.error('[payfastCallback] unhandled error', (error as Error)?.message);
    return Response.json({ ok: false, error: 'callback error' });
  }
}