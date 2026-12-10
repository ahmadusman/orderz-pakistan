import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { verifyUberSignature, loadUberConfig, applyDeliveryUpdate } from '../../shared/uberDirect.ts';

// Uber Direct webhook receiver: https://ofpk.base44.app/functions/uberDirectWebhook
//
// Handles event.delivery_status (status + courier + fee changes) and
// event.courier_update (live courier location). Every request is authenticated
// with the hex HMAC-SHA256 signature over the raw body, keyed with the
// vendor's Uber client secret — anyone can reach this endpoint.
//
// Processing is idempotent: order side effects fire only on status transitions,
// so Uber's retries never double-update an order.

export default async function (req: Request) {
  try {
    const rawBody = await req.text();

    let event: any = null;
    try { event = JSON.parse(rawBody); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }

    const kind = event?.kind || event?.event_type || '';
    if (kind !== 'event.delivery_status' && kind !== 'event.courier_update') {
      return Response.json({ ignored: true, reason: `unhandled event kind: ${kind || 'unknown'}` });
    }

    const deliveryId = event?.delivery_id || event?.data?.id;
    if (!deliveryId) return Response.json({ ignored: true, reason: 'no delivery_id' });

    const base44 = createClientFromRequest(req);
    const service = base44.asServiceRole;

    // Find the dispatch this delivery belongs to.
    const dispatches = await service.entities.DeliveryDispatch.filter({ external_delivery_id: deliveryId }).catch(() => []);
    if (!dispatches || !dispatches.length) {
      // Unknown delivery — acknowledge so Uber stops retrying.
      return Response.json({ ignored: true, reason: 'no dispatch for this delivery' });
    }
    const dispatch = dispatches[0];

    // Authenticate: HMAC-SHA256 of the raw body with the vendor's client secret.
    const config = await loadUberConfig(service, dispatch.vendor_id);
    const signature = req.headers.get('x-uber-signature') || req.headers.get('x-ups-signature') || '';
    // Try the dedicated webhook signing secret first, then the client secret —
    // Uber signs with whichever is configured in the vendor's portal.
    let valid = false;
    for (const secret of [config?.webhook_signing_secret, config?.api_secret]) {
      if (!secret) continue;
      valid = await verifyUberSignature(rawBody, signature, secret);
      if (valid) break;
    }
    if (!valid) {
      return Response.json({ error: 'Invalid signature' }, { status: 401 });
    }

    if (kind === 'event.courier_update') {
      const courier = event?.data?.courier;
      if (courier?.location && (courier.location.lat || courier.location.lng)) {
        await service.entities.DeliveryDispatch.update(dispatch.id, {
          driver_location: {
            lat: courier.location.lat,
            lng: courier.location.lng,
            updated_at: new Date().toISOString(),
          },
        }).catch(() => {});
      }
      return Response.json({ ok: true, kind });
    }

    // event.delivery_status: apply the full delivery payload (status, courier,
    // tracking url, fees — including what Uber bills on a cancelled delivery).
    const deliveryData = event?.data || {};
    if (!deliveryData.status && event?.status) deliveryData.status = event.status;
    const updates = await applyDeliveryUpdate(service, dispatch, deliveryData);
    return Response.json({ ok: true, kind, status: updates.status });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}