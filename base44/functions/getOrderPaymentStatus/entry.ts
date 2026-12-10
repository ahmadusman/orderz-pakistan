import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { guardRateLimit } from '../../shared/rateLimit.ts';
import { AWAITING_VERIFICATION_STATUS } from '../../shared/manualPayments.ts';

// ORDER PAYMENT STATUS — what the customer's browser is allowed to know after
// returning from a hosted gateway (PayFast SUCCESS_URL / FAILURE_URL).
//
// The page reads the TRUTH from the database, never from the URL: the order's
// payment_status is written by the verified server callback (payfastCallback)
// or by the vendor in Pending Payments. This function only projects it.
//
// The Order entity is vendor+admin read, so a customer (and a guest, who has no
// account at all) cannot read it directly. Authorization here mirrors the rest
// of the payment flow:
//   - the order's own customer, its vendor, or an admin — always
//   - a GUEST order (no customer_user_id) — the phone number it was placed with
//     is its proof of ownership, the same rule submitManualPaymentProof and
//     createPayfastCheckout use
// Anything else gets { authorized: false } and no order data at all.

const digits = (value: any) => String(value || '').replace(/\D/g, '');

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));

    const rl = guardRateLimit(req, user?.id, 120, 60 * 1000);
    if (rl) return rl;

    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.order_id || '').trim();
    if (!orderId) return Response.json({ error: 'order_id is required' }, { status: 400 });

    const order = await base44.asServiceRole.entities.Order
      .get(orderId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

    const isOwner = !!user && !!order.customer_user_id && order.customer_user_id === user.id;
    const isVendor = !!user && order.vendor_id === user.id;
    const isAdmin = !!user && user.role === 'admin';
    const isGuestOwner = !order.customer_user_id
      && digits(body?.customer_phone).length >= 6
      && digits(body?.customer_phone) === digits(order.customer_phone);
    const authorized = isOwner || isVendor || isAdmin || isGuestOwner;

    if (!authorized) {
      // No hint whether the order exists beyond this: just say what would unlock it.
      return Response.json({
        authorized: false,
        requires_phone: !order.customer_user_id,
      });
    }

    const profiles = await base44.asServiceRole.entities.PublicVendorProfile
      .filter({ vendor_id: order.vendor_id })
      .catch(() => []);
    const profile: any = profiles?.[0] || {};

    const paymentStatus = String(order.payment_status || 'pending');

    return Response.json({
      authorized: true,
      viewer_is_customer: isOwner,
      awaiting_gateway: paymentStatus === AWAITING_VERIFICATION_STATUS,
      order: {
        id: order.id,
        order_number: order.order_number || '',
        status: order.status || '',
        payment_status: paymentStatus,
        payment_method: order.payment_method || '',
        total_amount: Number(order.total_amount) || 0,
        created_date: order.created_date || null,
        // Shown on the failure card only — why the charge did not go through.
        payment_failure_reason: paymentStatus === 'failed'
          ? String(order.payment_failure_reason || '')
          : '',
      },
      store: {
        name: profile.vendor_store_name || '',
        slug: profile.vendor_slug || '',
        currency: profile.vendor_currency || 'PKR',
      },
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}