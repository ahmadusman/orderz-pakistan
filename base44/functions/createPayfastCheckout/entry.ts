import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  AWAITING_VERIFICATION_STATUS,
  auditEntry,
  appendAudit,
} from '../../shared/manualPayments.ts';

// PAYFAST (gopayfast, Pakistan) — HOSTED CHECKOUT, initiated server-side only.
//
// The Secured Key is a merchant secret: it never leaves this function. The browser
// receives only the fields it must POST to PayFast's hosted page (TOKEN, never the
// key), so nothing credential-shaped can be read from the client.
//
// THE MONEY RULE (same as a manual transfer): PayFast settles asynchronously and
// nothing here can see the money. So starting a checkout puts the order in
// payment_status 'awaiting_verification' — not paid, not workable, not
// kitchen-visible — until the callback (payfastCallback) or the vendor in Pending
// Payments confirms the payment. A returned token is NOT proof of payment.

const PAYFAST_BASE_URL = {
  sandbox: 'https://ipguat.apps.net.pk/Ecommerce/api/Transaction/',
  live: 'https://ipg1.apps.net.pk/Ecommerce/api/Transaction/',
};

// The hosted-checkout form version PayFast documents for its merchant cart.
const PAYFAST_VERSION = 'MERCHANT-CART-0.1';

// PayFast calls payfastCallback twice, for two different jobs: server-to-server
// on CHECKOUT_URL (the verified result — the only thing that can mark the order
// paid) and as the customer's browser redirect on SUCCESS_URL / FAILURE_URL,
// which that function bounces on to the order status page.

function appOrigin(req: Request): string {
  const header = req.headers.get('x-base44-app-url') || req.headers.get('origin') || '';
  return (header || 'https://orderzpk.base44.app').replace(/\/+$/, '');
}

// PayFast takes the amount as a plain decimal string ("1250.00"), never a float.
function amountString(value: any): string {
  const n = Number(value) || 0;
  return (Math.round(n * 100) / 100).toFixed(2);
}

// PayFast expects the local (Pakistan) time in 'YYYY-MM-DD HH:mm:ss'.
function payfastOrderDate(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
}

// PayFast's hosted form takes a merchant-generated SIGNATURE string (their guide's
// sample is a random value); it is not a hash of the secured key, so no secret is
// ever embedded in it. Unique per attempt, tied to the basket for traceability.
function signatureFor(basketId: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${hex}-${basketId}`;
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));

    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.order_id || '').trim();
    if (!orderId) return Response.json({ error: 'order_id is required' }, { status: 400 });

    const order = await base44.asServiceRole.entities.Order
      .get(orderId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

    // Only the customer who owns the order, the vendor it belongs to, or an admin
    // may start its checkout. Everyone else gets a plain 404 — no hint it exists.
    // A GUEST order carries no customer_user_id, so the phone number the order was
    // placed with is its proof of ownership — the same rule submitManualPaymentProof
    // uses. Without it a guest (web menu, no account) could never pay online.
    const digits = (v: any) => String(v || '').replace(/\D/g, '');
    const isOwner = !!user && !!order.customer_user_id && order.customer_user_id === user.id;
    const isVendor = !!user && order.vendor_id === user.id;
    const isAdmin = !!user && user.role === 'admin';
    const isGuestOwner = !order.customer_user_id
      && digits(body?.customer_phone).length >= 6
      && digits(body?.customer_phone) === digits(order.customer_phone);
    if (!isOwner && !isVendor && !isAdmin && !isGuestOwner) {
      return Response.json({ error: 'Order not found' }, { status: 404 });
    }

    if (String(order.payment_status) === 'paid') {
      return Response.json({ error: 'This order is already paid.' }, { status: 409 });
    }

    const total = Number(order.total_amount) || 0;
    if (!(total > 0)) {
      return Response.json({ error: 'This order has nothing to pay.' }, { status: 400 });
    }

    // PayFast credentials — read server-side only.
    const creds = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: order.vendor_id });
    const cred: any = creds?.[0] || {};
    if (!cred.payfast_enabled) {
      return Response.json(
        { error: 'PayFast is not enabled for this store.', code: 'payfast_disabled' },
        { status: 400 }
      );
    }
    const merchantId = String(cred.payfast_merchant_id || '').trim();
    const securedKey = String(cred.payfast_secured_key || '').trim();
    if (!merchantId || !securedKey) {
      return Response.json(
        { error: 'PayFast is not configured for this store yet.', code: 'payfast_not_configured' },
        { status: 400 }
      );
    }
    const mode = cred.payfast_mode === 'live' ? 'live' : 'sandbox';
    const base = PAYFAST_BASE_URL[mode];

    const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id });
    const profile: any = profiles?.[0] || {};
    const merchantName = String(cred.payfast_merchant_name || profile.vendor_store_name || 'OrderFlow').trim();
    const currency = String(profile.vendor_currency || 'PKR').toUpperCase();

    // Customer contact details for the hosted page.
    let customerEmail = String(user?.email || '').trim() || String(profile.vendor_email || '').trim();
    if (order.customer_user_id) {
      const customer = await base44.asServiceRole.entities.User.get(order.customer_user_id).catch(() => null);
      if (customer?.email) customerEmail = String(customer.email);
    }

    const basketId = String(order.id);
    const txnamt = amountString(total);

    // 1) ACCESS TOKEN — the only place the secured key is sent. Logged without it.
    const tokenForm = new URLSearchParams({
      MERCHANT_ID: merchantId,
      SECURED_KEY: securedKey,
      BASKET_ID: basketId,
      TXNAMT: txnamt,
    });
    console.log('[payfast] GetAccessToken request', {
      url: `${base}GetAccessToken`,
      mode,
      MERCHANT_ID: merchantId,
      BASKET_ID: basketId,
      TXNAMT: txnamt,
    });

    const tokenRes = await fetch(`${base}GetAccessToken`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenForm.toString(),
      signal: AbortSignal.timeout(15000),
    });
    const tokenText = await tokenRes.text();
    console.log('[payfast] GetAccessToken response', { status: tokenRes.status, body: tokenText });

    let tokenPayload: any = {};
    try { tokenPayload = JSON.parse(tokenText); } catch (_) { tokenPayload = {}; }
    const accessToken = tokenPayload?.ACCESS_TOKEN;
    if (!accessToken) {
      return Response.json(
        {
          error: 'PayFast did not return an access token — check the Merchant ID and Secured Key.',
          code: 'payfast_token_failed',
          status: tokenRes.status,
          payfast_error: tokenPayload?.errorDescription || null,
        },
        { status: 502 }
      );
    }

    // 2) The order now waits for the money. PayFast settles out of band, so this is
    // NOT paid: it lands in the vendor's Pending Payments queue with the BASKET_ID
    // (our order id) as the reference the vendor checks against.
    const nowIso = new Date().toISOString();
    const actorRole = isVendor ? 'vendor' : (isAdmin && !isOwner && !isGuestOwner ? 'admin' : 'customer');
    await base44.asServiceRole.entities.Order.update(order.id, {
      payment_status: AWAITING_VERIFICATION_STATUS,
      payment_method: 'payfast',
      payment_reference: basketId,
      payment_failure_reason: null,
      payment_submitted_at: nowIso,
      payment_audit: appendAudit(order.payment_audit, auditEntry({
        action: 'submitted',
        actor_id: user?.id || '',
        actor_name: user?.full_name || order.customer_name || 'Customer',
        actor_role: actorRole as any,
        amount: total,
        method: 'payfast',
        note: `PayFast checkout started (BASKET_ID ${basketId}, ${mode})`,
      })),
    });

    // 3) Everything the browser needs to POST to the hosted page — and nothing more.
    const origin = appOrigin(req);
    const callbackUrl = `${origin}/functions/payfastCallback`;
    // The browser comes back here with the basket id only — no signature, so the
    // callback redirects it to the order page and changes nothing.
    const returnUrl = `${callbackUrl}?basket_id=${encodeURIComponent(basketId)}`;

    const fields = {
      MERCHANT_ID: merchantId,
      MERCHANT_NAME: merchantName,
      TOKEN: String(accessToken),
      PROCCODE: '00',
      TXNAMT: txnamt,
      CURRENCY_CODE: currency,
      BASKET_ID: basketId,
      ORDER_DATE: payfastOrderDate(),
      TXNDESC: `Order ${order.id} - ${merchantName}`,
      CUSTOMER_MOBILE_NO: String(order.customer_phone || '').trim(),
      CUSTOMER_EMAIL_ADDRESS: customerEmail,
      SUCCESS_URL: returnUrl,
      FAILURE_URL: returnUrl,
      CHECKOUT_URL: callbackUrl,
      SIGNATURE: signatureFor(basketId),
      VERSION: PAYFAST_VERSION,
    };

    return Response.json({
      post_url: `${base}PostTransaction`,
      fields,
      order_id: order.id,
      basket_id: basketId,
      mode,
      amount: txnamt,
      currency,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}