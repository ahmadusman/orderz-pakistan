import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Records that the vendor OPENED a WhatsApp status update for an order
// (the wa.me click-to-chat from the persistent prompt). 'Opened' is the
// honest label — the platform cannot see whether the message was actually
// sent in WhatsApp. The record retires the prompt for that status so the
// vendor doesn't send the same status twice, and shows in the order's
// activity history. Atomic $push: a concurrent status append on the same
// order can never lose this record to a read-modify-write race.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { order_id, status } = await req.json();
    if (!order_id || !status) {
      return Response.json({ error: 'order_id and status are required' }, { status: 400 });
    }

    // Ownership check via the user-scoped read (RLS): a vendor only sees
    // their own orders, so this doubles as the authorisation gate.
    const orders = await base44.entities.Order.filter({ id: order_id });
    const order = orders?.[0];
    if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

    const record = {
      status,
      opened_at: new Date().toISOString(),
      opened_by_id: user.id,
      opened_by_name: user.full_name || '',
    };

    await base44.entities.Order.updateMany(
      { id: order_id },
      { $push: { whatsapp_updates: record } }
    );

    return Response.json({ ok: true, record });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}