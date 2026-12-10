import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

// Releases a table's open-check pointer when its order is no longer an open
// check. Invoked by the "Release Table Check Pointer" workflow on Order
// updates — this is the path that catches every way an order can end WITHOUT
// going through POS settlement (dashboard cancellation, marking delivered
// from Order Management, refunds, and any future path).
//
// Safe by construction — no auth needed: it only ever clears a pointer whose
// order it re-verifies as closed (not payment-pending, or cancelled /
// delivered), so any caller can only perform cleanup that is correct by
// definition. It can never release the pointer of a still-open check.
export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const order_id = body?.order_id || '';
    if (!order_id) return Response.json({ error: 'order_id required' }, { status: 400 });

    // Re-fetch fresh: the workflow passes only the id, and the order is
    // judged by its current state, not the (possibly truncated) trigger data.
    const order = await base44.asServiceRole.entities.Order.get(order_id).catch(() => null);
    if (!order || !order.table_id) {
      return Response.json({ success: true, released: false, reason: 'no table on order' });
    }

    // Mirror get_open_checks' definition of an open check exactly.
    const OPEN_STATUSES = ['pending', 'confirmed', 'preparing', 'ready'];
    const stillOpen = order.payment_status === 'pending' && OPEN_STATUSES.includes(order.status);
    if (stillOpen) {
      return Response.json({ success: true, released: false, reason: 'check still open' });
    }

    const table = await base44.asServiceRole.entities.Table.get(order.table_id).catch(() => null);
    if (!table || table.vendor_id !== order.vendor_id || table.current_order_id !== order_id) {
      // Pointer already released, or the table points at a newer check.
      return Response.json({ success: true, released: false, reason: 'pointer already released' });
    }

    await base44.asServiceRole.entities.Table.update(order.table_id, {
      current_order_id: null,
      last_guest_ping: null,
      ...(table.status === 'needs_bill' ? { status: 'occupied' } : {}),
    });
    return Response.json({ success: true, released: true });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}