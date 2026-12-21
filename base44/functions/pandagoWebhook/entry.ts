import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadPandagoConfig, verifyPandagoSignature, applyPandagoUpdate } from '../../shared/pandago.ts';

// pandago order-status callback: https://orderzpk.base44.app/functions/pandagoWebhook
//
// This URL is registered with pandago's ops team (a callback URL is part of the
// Client registration), so it is public — anyone can POST to it. Every request
// is therefore authenticated with the hex HMAC-SHA256 signature pandago sends
// in X-Signature-SHA256, keyed with the vendor's own callback secret.
//
// Processing is idempotent twice over: a callback whose updated_at is not newer
// than the one already applied is dropped, and order side effects fire only on
// a status transition — so pandago's retries and out-of-order deliveries can
// never double-update an order.

export default async function (req: Request) {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const rawBody = await req.text();
    let payload: any = null;
    try { payload = JSON.parse(rawBody); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }

    const pandagoOrderId = String(payload?.order_id || '');
    const clientOrderId = String(payload?.client_order_id || '');
    if (!pandagoOrderId && !clientOrderId) {
      return Response.json({ ignored: true, reason: 'no order id' });
    }

    const base44 = createClientFromRequest(req);
    const service = base44.asServiceRole;

    // Which dispatch is this? Our own order id (client_order_id) is the
    // authoritative link; the pandago id is the fallback for a re-keyed order.
    let dispatch: any = null;
    if (pandagoOrderId) {
      const rows = await service.entities.DeliveryDispatch.filter({ external_delivery_id: pandagoOrderId }).catch(() => []);
      dispatch = rows && rows.length ? rows[0] : null;
    }
    if (!dispatch && clientOrderId) {
      const rows = await service.entities.DeliveryDispatch.filter({ order_id: clientOrderId, partner: 'pandago' }).catch(() => []);
      dispatch = rows && rows.length ? rows[0] : null;
    }
    if (!dispatch) {
      // Unknown order — acknowledge so pandago stops retrying.
      return Response.json({ ignored: true, reason: 'no dispatch for this order' });
    }

    // Authenticate BEFORE touching the record.
    const config = await loadPandagoConfig(service, dispatch.vendor_id);
    const secret = config?.callback_secret;
    if (!secret) {
      return Response.json({ error: 'Callback secret is not configured for this store' }, { status: 401 });
    }
    const signature = req.headers.get('x-signature-sha256') || '';
    const valid = await verifyPandagoSignature(rawBody, signature, secret);
    if (!valid) return Response.json({ error: 'Invalid signature' }, { status: 401 });

    // Terminal dispatches never move again.
    if (['delivered', 'cancelled'].includes(dispatch.status)) {
      return Response.json({ ok: true, ignored: true, reason: `dispatch already ${dispatch.status}` });
    }

    // Stale or duplicate: not newer than what we already applied.
    const incomingAt = Number(payload?.updated_at) || 0;
    const appliedAt = Number(dispatch.callback_at) || 0;
    if (incomingAt && appliedAt && incomingAt <= appliedAt) {
      return Response.json({ ok: true, ignored: true, reason: 'stale callback' });
    }

    const updates = await applyPandagoUpdate(service, dispatch, payload);
    return Response.json({ ok: true, status: updates.status, partner_status: updates.partner_status });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}