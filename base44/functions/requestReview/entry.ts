import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { sendWhatsAppMessage } from '../../shared/sendWhatsApp.ts';

// Scheduled (every 5 min). Finds completed orders whose review-request delay has
// passed, that have no existing review and no prior request, and invites the
// customer once. Channel follows how they ordered: WhatsApp for WhatsApp orders,
// email where an address exists, otherwise the link lives on the order-status
// page. One request per order, never to an opted-out customer. CASL: the
// request is a transactional follow-up to a completed order, carries no
// promotional content, and includes an opt-out path.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const origin = new URL(req.url).origin;
    const since = Date.now() - 14 * 86400000;
    const delivered = await base44.asServiceRole.entities.Order.filter({ status: 'delivered' }, '-updated_date', 80);
    const settingsCache = {};
    let processed = 0;

    for (const order of delivered) {
      try {
        if (new Date(order.created_date).getTime() < since) continue;
        const reqs = await base44.asServiceRole.entities.ReviewRequest.filter({ order_id: order.id });
        if (reqs.length) continue;
        const revs = await base44.asServiceRole.entities.Review.filter({ order_id: order.id });
        if (revs.length) { await markSkipped(base44, order); continue; }

        const settings = await getSettings(base44, settingsCache, order.vendor_id);
        if (settings.enabled === false) { await markSkipped(base44, order); continue; }

        const completedAt = new Date(order.updated_date).getTime();
        const isDelivery = (order.order_type || order.delivery_type) === 'delivery';
        const delayMin = isDelivery ? (settings.delivery_delay_minutes ?? 120) : (settings.pickup_dinein_delay_minutes ?? 30);
        if (Date.now() - completedAt < delayMin * 60000) continue;

        if (await isOptedOut(base44, order)) { await markSkipped(base44, order); continue; }

        const phone = order.customer_phone;
        const email = order.customer_email;
        // An admin-created listing's vendor id is a UUID, which the User
        // collection rejects outright; its name lives on the public profile.
        let storeName = 'your recent order';
        try {
          storeName = (await base44.asServiceRole.entities.User.filter({ id: order.vendor_id }))[0]?.vendor_store_name || storeName;
        } catch {
          const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id });
          storeName = profiles[0]?.vendor_store_name || storeName;
        }
        const link = `${origin}/ReviewForm?order=${order.id}`;
        const greet = order.customer_name ? `Hi ${order.customer_name},` : 'Hi,';
        const body = `${greet} thanks for ordering from ${storeName}! How was it? Rate us here: ${link}\n\nReply STOP to opt out of review requests.`;

        let channel = 'link';
        if (order.source === 'whatsapp' && phone && settings.whatsapp_enabled !== false) {
          try { await sendWhatsAppMessage(base44, phone, body); channel = 'whatsapp'; } catch {}
        } else if (email && settings.email_enabled !== false) {
          try {
            await base44.asServiceRole.integrations.Core.SendEmail({
              to: email,
              subject: `How was your order from ${storeName}?`,
              body: `${greet}\n\nThanks for ordering from ${storeName}. We'd love your feedback — it takes 10 seconds:\n${link}\n\nYou can opt out of review requests any time by replying STOP.`,
            });
            channel = 'email';
          } catch {}
        }

        await base44.asServiceRole.entities.ReviewRequest.create({
          vendor_id: order.vendor_id, order_id: order.id, channel, status: 'sent', sent_at: new Date().toISOString(),
        });
        processed++;
      } catch {}
    }
    return Response.json({ success: true, processed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

async function getSettings(base44, cache, vendorId) {
  if (cache[vendorId]) return cache[vendorId];
  const arr = await base44.asServiceRole.entities.ReviewSettings.filter({ vendor_id: vendorId });
  const s = arr[0] || { enabled: true, delivery_delay_minutes: 120, pickup_dinein_delay_minutes: 30, whatsapp_enabled: true, email_enabled: true };
  cache[vendorId] = s;
  return s;
}

async function markSkipped(base44, order) {
  await base44.asServiceRole.entities.ReviewRequest.create({
    vendor_id: order.vendor_id, order_id: order.id, channel: 'skipped', status: 'skipped', sent_at: new Date().toISOString(),
  });
}

async function isOptedOut(base44, order) {
  const idents = [order.customer_phone, order.customer_email].filter(Boolean).map((s) => s.toLowerCase().replace(/\s+/g, ''));
  if (!idents.length) return false;
  const outs = await base44.asServiceRole.entities.ReviewOptOut.filter({ vendor_id: order.vendor_id });
  return outs.some((o) => idents.includes((o.identifier || '').toLowerCase().replace(/\s+/g, '')));
}