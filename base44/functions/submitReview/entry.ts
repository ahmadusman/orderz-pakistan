import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { channelOf } from '../../shared/orderChannel.ts';

// Public endpoint the customer review form calls. Two actions:
//   getContext — returns order context so the form can render (store name,
//               items, whether the customer may still review).
//   submit    — validates the order exists, hasn't been reviewed, and the
//               customer hasn't opted out, then creates an immutable Review.
// Reviews are always tied to a real order — no unattached reviews — which is
// what keeps spam and competitor sabotage out.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { action, order_id, rating, comment, item_ratings } = body;
    if (!order_id) return Response.json({ error: 'Order ID required' }, { status: 400 });

    let orders = [];
    try { orders = await base44.asServiceRole.entities.Order.filter({ id: order_id }); } catch {}
    if (!orders.length) return Response.json({ error: 'Order not found' }, { status: 404 });
    const order = orders[0];

    if (action === 'getContext') {
      const existing = await base44.asServiceRole.entities.Review.filter({ order_id });
      const optedOut = await isOptedOut(base44, order);
      return Response.json({
        vendor_store_name: (await vendorName(base44, order.vendor_id)) || 'this restaurant',
        order_number: order.order_number,
        customer_name: order.customer_name,
        items: (order.items || []).map((i) => ({ name: i.name })),
        can_review: existing.length === 0 && !optedOut,
        already_reviewed: existing.length > 0,
        opted_out: optedOut,
      });
    }

    // submit
    if (!rating || rating < 1 || rating > 5) return Response.json({ error: 'A 1-5 star rating is required' }, { status: 400 });
    const existing = await base44.asServiceRole.entities.Review.filter({ order_id });
    if (existing.length) return Response.json({ error: 'You have already reviewed this order' }, { status: 409 });
    if (await isOptedOut(base44, order)) return Response.json({ error: 'You have opted out of review requests' }, { status: 403 });

    const review = await base44.asServiceRole.entities.Review.create({
      vendor_id: order.vendor_id,
      order_id: order.id,
      order_number: order.order_number,
      customer_name: order.customer_name || 'Customer',
      customer_phone: order.customer_phone || '',
      customer_email: order.customer_email || '',
      rating: Math.round(rating),
      comment: (comment || '').slice(0, 2000),
      item_ratings: Array.isArray(item_ratings)
        ? item_ratings
            .filter((r) => r && r.name && r.rating >= 1 && r.rating <= 5)
            .map((r) => ({ name: String(r.name).slice(0, 200), rating: Math.round(r.rating) }))
        : [],
      order_source: channelOf(order),
      fulfilment_type: order.order_type || order.delivery_type || 'dine_in',
      request_channel: 'link',
      status: 'new',
    });
    // Mark requested so the proactive sender never invites for this order again.
    await base44.asServiceRole.entities.ReviewRequest.create({
      vendor_id: order.vendor_id, order_id: order.id, channel: 'link', status: 'sent', sent_at: new Date().toISOString(),
    });
    return Response.json({ success: true, review });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

async function vendorName(base44, vendorId) {
  // An admin-created listing's vendor id is a UUID, which the User collection
  // rejects outright; its name lives on the public profile.
  try {
    const v = await base44.asServiceRole.entities.User.filter({ id: vendorId });
    if (v[0]?.vendor_store_name) return v[0].vendor_store_name;
  } catch { /* not a User record → fall through to the profile */ }
  const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
  return profiles[0]?.vendor_store_name;
}

async function isOptedOut(base44, order) {
  const idents = [order.customer_phone, order.customer_email]
    .filter(Boolean)
    .map((s) => s.toLowerCase().replace(/\s+/g, ''));
  if (!idents.length) return false;
  const outs = await base44.asServiceRole.entities.ReviewOptOut.filter({ vendor_id: order.vendor_id });
  return outs.some((o) => idents.includes((o.identifier || '').toLowerCase().replace(/\s+/g, '')));
}