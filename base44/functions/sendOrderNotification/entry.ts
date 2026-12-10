import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { sendFcmToVendorDevices } from '../../shared/fcm.ts';
import { AWAITING_STATUS } from '../../shared/awaitingPayment.ts';

// New-order push to the vendor's devices. Triggered by the "New Order FCM
// Notification" workflow on Order create. An order awaiting an online gateway
// payment (Stripe / PayPal) is NOT a sale yet — it is invisible to the
// vendor's board and must not alert here; the alert fires once, when the
// capture completes (vendorPayment → sendFcmToVendorDevices).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const body = await req.json();
    const { event, data } = body;

    // Only handle new order creation
    if (event?.type !== 'create') {
      return Response.json({ skipped: true });
    }

    const order = data;
    if (!order?.vendor_id) {
      return Response.json({ skipped: true, reason: 'no vendor_id' });
    }

    if (order.status === AWAITING_STATUS) {
      return Response.json({ skipped: true, reason: 'awaiting_payment' });
    }

    const { sent } = await sendFcmToVendorDevices(base44, order.vendor_id, {
      title: '🛎️ New Order Received!',
      body: `Order #${order.order_number || 'N/A'} from ${order.customer_name || 'Customer'} — ${order.currency || ''} ${order.total_amount ? Number(order.total_amount).toFixed(2) : '0.00'}`,
      data: {
        order_id: order.id || '',
        order_number: order.order_number || 'N/A',
        vendor_id: order.vendor_id
      },
      link: '/OrderManagement'
    });

    return Response.json({ success: true, sent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});