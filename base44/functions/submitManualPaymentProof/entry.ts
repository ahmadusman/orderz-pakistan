import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { sendFcmToVendorDevices } from '../../shared/fcm.ts';
import {
  AWAITING_VERIFICATION_STATUS,
  manualMethodLabel,
  auditEntry,
  appendAudit,
} from '../../shared/manualPayments.ts';

// The customer's end of a manual pay-by-transfer order: "I've sent the
// payment", with an OPTIONAL receipt (uploaded to PRIVATE storage — the
// screenshot never becomes world-readable; the vendor views it through a
// signed URL).
//
// This never marks the order paid. It records the customer's claim
// (payment_submitted_at) so the order lands in the vendor's Pending Payments
// queue, and it notifies the vendor. Only verifyManualPayment can confirm the
// money.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    const body = await req.json().catch(() => ({}));
    const { order_id, file_uri, file_name, note, customer_phone } = body || {};
    if (!order_id) return Response.json({ error: 'order_id is required' }, { status: 400 });

    const orders = await base44.asServiceRole.entities.Order.filter({ id: order_id });
    const order = orders?.[0];
    if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

    // Ownership: the signed-in customer who placed it, the vendor (or an admin)
    // acting on the customer's behalf, or — for a guest order, which carries no
    // customer_user_id — the phone number the order was placed with.
    const isCustomer = user && order.customer_user_id && order.customer_user_id === user.id;
    const isVendorOrAdmin = user && (order.vendor_id === user.id || user.role === 'admin');
    const digits = (v: any) => String(v || '').replace(/\D/g, '');
    const isGuestOwner = !order.customer_user_id
      && digits(customer_phone).length >= 6
      && digits(customer_phone) === digits(order.customer_phone);
    if (!isCustomer && !isVendorOrAdmin && !isGuestOwner) {
      return Response.json({ error: 'Order not found' }, { status: 404 });
    }

    if (String(order.payment_status) !== AWAITING_VERIFICATION_STATUS) {
      return Response.json({
        error: 'This order is not waiting for a transfer any more.',
        code: 'not_awaiting_verification',
        payment_status: order.payment_status,
      }, { status: 409 });
    }

    const nowIso = new Date().toISOString();
    const patch: any = {
      payment_submitted_at: nowIso,
      payment_audit: appendAudit(order.payment_audit, auditEntry({
        action: 'submitted',
        actor_id: user?.id || '',
        actor_name: order.customer_name || '',
        actor_role: 'customer',
        amount: Number(order.total_amount) || 0,
        method: order.payment_method,
        note: note ? String(note) : '',
      })),
    };
    // A receipt replaces the previous one only when a new file is supplied — a
    // second "I've sent it" without a new screenshot keeps the proof on file.
    if (file_uri) {
      patch.payment_proof = {
        file_uri: String(file_uri),
        file_name: String(file_name || 'payment-proof'),
        uploaded_at: nowIso,
        note: note ? String(note) : '',
      };
    }

    const updated = await base44.asServiceRole.entities.Order.update(order.id, patch);

    // Tell the vendor there is a transfer to check. Best-effort: the order is
    // already in their Pending Payments queue.
    await sendFcmToVendorDevices(base44, order.vendor_id, {
      title: '💰 Payment sent — please verify',
      body: `Order #${order.order_number} — ${manualMethodLabel(order.payment_method)} transfer marked as sent. Check your account and confirm it.`,
      data: {
        order_id: order.id,
        order_number: order.order_number || '',
        vendor_id: order.vendor_id,
      },
      link: '/PendingPayments',
    }).catch(() => {});

    return Response.json({ ok: true, order: updated });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}