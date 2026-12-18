import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import { isCounterChannel } from '../../shared/orderChannel.ts';

// Kitchen Display System round lifecycle.
//
// The KDS marks one fired round ready at a time (waiter checks carry lines
// grouped by fired_at). The whole order only becomes 'ready' once every
// non-voided line is cooked, and a round appended after the kitchen finished
// the check re-opens it (managePOSTerminal flips status back on append).
//
// Auth: the KDS is a dashboard / standalone-PWA surface driven by the
// vendor's own logged-in session — not a terminal-token surface — so this
// function authenticates via base44.auth.me() and authorizes against the
// order's vendor.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action, order_id, round_key } = body || {};
    if (action !== 'mark_ready' || !order_id)
      return Response.json({ error: 'Missing or invalid fields' }, { status: 400 });

    let order: any = null;
    try {
      order = await base44.entities.Order.get(order_id);
    } catch {
      return Response.json({ error: 'Order not found' }, { status: 404 });
    }
    if (!order || (order.vendor_id !== user.id && user.role !== 'admin'))
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    // Cooking and payment are separate axes: a counter order is often paid
    // BEFORE it is cooked. Only a cancelled/finished order is closed to the
    // kitchen — payment status never blocks a mark-ready.
    if (['cancelled', 'delivered'].includes(order.status))
      return Response.json({ error: 'This order is no longer open' }, { status: 409 });

    const voidedIds = new Set((order.voided_lines || []).map((v: any) => v.line_id));
    // Round membership: a provided key (possibly '' — the implicit round of
    // legacy lines that carry no fired_at) matches exactly that round; an
    // absent key marks every remaining line on the order.
    const inRound = (l: any) =>
      round_key === undefined ? true : (l.fired_at || '') === round_key;
    const targets = (order.items || []).filter(
      (l: any) => !voidedIds.has(l.line_id) && l.item_status !== 'ready' && inRound(l)
    );
    if (targets.length === 0)
      return Response.json({ success: true, order, nothing_to_mark: true });

    if (targets.every((l: any) => l.line_id)) {
      // Positional $set per line: a concurrent append ($push of a new round)
      // can never be clobbered, unlike a read-modify-write of the whole
      // items array.
      for (const l of targets) {
        await base44.asServiceRole.entities.Order.updateMany(
          { id: order_id, 'items.line_id': l.line_id },
          { $set: { 'items.$.item_status': 'ready' } }
        );
      }
    } else {
      // Legacy lines without line_id (old online/POS orders): single
      // read-modify-write of the items array. These orders never receive
      // appended rounds, so the lost-update window is immaterial.
      const freshForWrite = await base44.asServiceRole.entities.Order.get(order_id);
      const targetIds = new Set(targets.map((l: any) => l.line_id));
      const items = (freshForWrite.items || []).map((l: any) =>
        targetIds.has(l.line_id) && l.item_status !== 'ready'
          ? { ...l, item_status: 'ready' }
          : l
      );
      await base44.asServiceRole.entities.Order.update(order_id, { items });
    }

    // Coarse order-level status: 'ready' only when the whole check is cooked.
    const fresh: any = await base44.asServiceRole.entities.Order.get(order_id);
    const live = (fresh.items || []).filter((l: any) => !voidedIds.has(l.line_id));
    const allReady = live.every((l: any) => l.item_status === 'ready');
    let status = fresh.status;
    const boardActor = { name: 'kitchen board', type: 'system' as const };
    if (allReady && fresh.payment_status === 'paid' && isCounterChannel(fresh) && fresh.status !== 'delivered') {
      // A counter order paid up front has nothing left to collect once it's
      // cooked — complete it instead of parking it at 'ready' (also clears
      // orders already stuck at 'ready' from before this rule existed).
      status = 'delivered';
      await setOrderStatus({ base44: base44.asServiceRole, order: fresh, toStatus: status, actor: boardActor, reason: 'check cooked' });
    } else if (allReady && fresh.status !== 'ready') {
      status = 'ready';
      await setOrderStatus({ base44: base44.asServiceRole, order: fresh, toStatus: status, actor: boardActor, reason: 'check cooked' });
    } else if (!allReady && fresh.status === 'ready') {
      status = 'preparing';
      await setOrderStatus({ base44: base44.asServiceRole, order: fresh, toStatus: status, actor: boardActor, reason: 'new round fired' });
    }

    return Response.json({
      success: true,
      status,
      order: await base44.asServiceRole.entities.Order.get(order_id),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}