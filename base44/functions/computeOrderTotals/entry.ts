import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { computeOrderTotals } from '../../shared/orderPricing.ts';
import { guardRateLimit } from '../../shared/rateLimit.ts';
import { loadTipSettings } from '../../shared/tipSettings.ts';

// Public endpoint: the authoritative quote for what an order costs.
// Loads the vendor's menu, settings and coupons server-side and computes the
// full breakdown from stored prices — never from client-supplied figures.
// The customer menu may call this to show the server-verified total; the
// stored order is always created with the same computation via createOrder.
export default async function(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      vendor_id, items, delivery_type, delivery_location,
      coupon_code, scheduled_for, tip, tip_type, tip_percent, tip_fixed,
    } = body || {};

    if (!vendor_id || typeof vendor_id !== 'string') {
      return Response.json({ error: 'vendor_id is required' }, { status: 400 });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return Response.json({ error: 'items are required' }, { status: 400 });
    }

    const rl = guardRateLimit(req, vendor_id, 60, 60 * 1000);
    if (rl) return rl;

    const base44 = createClientFromRequest(req);

    const [profiles, menuItems, categories, schedules, coupons, deliveryZones] = await Promise.all([
      base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id }),
      base44.asServiceRole.entities.MenuItem.filter({ vendor_id }),
      base44.asServiceRole.entities.Category.filter({ vendor_id }),
      base44.asServiceRole.entities.AvailabilitySchedule.filter({ vendor_id }),
      base44.asServiceRole.entities.Coupon.filter({ vendor_id }),
      base44.asServiceRole.entities.DeliveryZone.filter({ vendor_id }),
    ]);

    const profile = Array.isArray(profiles) ? profiles[0] : profiles;
    if (!profile) {
      return Response.json({ error: 'Store not found' }, { status: 404 });
    }

    const scheduledForMs = scheduled_for ? new Date(scheduled_for).getTime() : null;

    const totals = computeOrderTotals({
      profile, menuItems, categories, schedules, coupons, deliveryZones,
      orderItems: items,
      deliveryType: delivery_type || 'pickup',
      deliveryLocation: delivery_location || null,
      scheduledForMs,
      nowMs: Date.now(),
      tip: tip || 0,
      tipRequest: { tip_type, tip_percent, tip_fixed },
      tipSettings: await loadTipSettings(base44, vendor_id, profile),
      couponCode: coupon_code || '',
    } as any);

    if (!totals.ok) {
      return Response.json({ ok: false, errors: totals.errors, totals }, { status: 400 });
    }

    return Response.json({ ok: true, totals });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}