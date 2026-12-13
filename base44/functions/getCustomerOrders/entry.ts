import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { guardRateLimit } from '../../shared/rateLimit.ts';
import {
  sanitizeOrderForCustomer, resolveCustomerOrderAccess, isCustomerOwnOrder,
  orderMatchesUserPhone,
} from '../../shared/customerOrderProjection.ts';

// The ONLY customer path to order data. The Order entity is vendor+admin read
// (its RLS read no longer matches customer_user_id), so every customer surface
// (order history, recommendations) reads here — authenticated as themselves,
// scoped to their own orders, and returned through the customer projection so
// vendor-internal annotations (void reasons, shortfall notes, the WhatsApp
// log) are stripped server-side.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const rl = guardRateLimit(req, user.id, 60, 60 * 1000);
    if (rl) return rl;

    const body = await req.json().catch(() => ({}));
    const vendor_id = body?.vendor_id || null;
    const order_id = body?.order_id || null;
    const limit = Math.min(Math.max(Number(body?.limit) || 20, 1), 100);
    const skip = Math.max(Number(body?.skip) || 0, 0);

    if (order_id) {
      const order = await base44.asServiceRole.entities.Order.get(order_id).catch(() => null);
      if (!isCustomerOwnOrder(order, user)) {
        return Response.json({ error: 'Order not found' }, { status: 404 });
      }
      return Response.json({ orders: [sanitizeOrderForCustomer(order)] });
    }

    const access = resolveCustomerOrderAccess(user, { vendor_id });
    if (!access.authorized) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // The account id is the primary link (createOrder binds it from the
    // session). Older web/phone orders — placed before that binding existed —
    // carry no customer_user_id at all; those are recovered by the customer's
    // OWN account phone, and only while they are still unattributed, so an
    // order belonging to another account is never shown, even on a shared
    // number.
    const accountPhone = user.customer_phone ? String(user.customer_phone).trim() : '';
    if (!accountPhone) {
      const orders = await base44.asServiceRole.entities.Order.filter(access.query, '-created_date', limit, skip);
      return Response.json({ orders: (orders || []).map(sanitizeOrderForCustomer) });
    }

    const window = limit + skip;
    const [byId, byPhone] = await Promise.all([
      base44.asServiceRole.entities.Order.filter(access.query, '-created_date', window),
      base44.asServiceRole.entities.Order.filter(
        { customer_phone: accountPhone, ...(vendor_id ? { vendor_id } : {}) },
        '-created_date',
        window
      ),
    ]);

    const merged = new Map<string, any>();
    for (const order of [...(byId || []), ...(byPhone || [])]) {
      if (!order?.id) continue;
      // Never surface an order bound to a different account.
      if (order.customer_user_id && order.customer_user_id !== user.id) continue;
      if (!order.customer_user_id && !orderMatchesUserPhone(order, user)) continue;
      merged.set(order.id, order);
    }
    const orders = [...merged.values()]
      .sort((a, b) => String(b.created_date || '').localeCompare(String(a.created_date || '')))
      .slice(skip, skip + limit);
    return Response.json({ orders: orders.map(sanitizeOrderForCustomer) });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
});