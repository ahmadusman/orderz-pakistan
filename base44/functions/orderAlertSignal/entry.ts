// Minimal new-order detection signal for the app-level OrderAlertProvider.
//
// The provider's polling fallback used to fetch 20 FULL order records every
// 15s on every vendor route (POS included) — ~45KB of payload plus JSON parse
// per tick on the same device the till UI runs on. Detection only needs an
// identifier, a timestamp and the routing/status fields, so this function
// returns exactly that projection (~0.17KB per order, ~14x smaller), scoped
// to the authenticated vendor only.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { channelOf } from '../../shared/orderChannel.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const orders = await base44.entities.Order.filter(
      { vendor_id: user.id }, '-created_date', 20
    );
    const signal = (Array.isArray(orders) ? orders : []).map((o) => ({
      id: o.id,
      created_date: o.created_date,
      status: o.status,
      source: channelOf(o),
      order_type: o.order_type,
    }));
    return Response.json({ orders: signal });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}