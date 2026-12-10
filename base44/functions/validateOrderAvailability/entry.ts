import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { evaluateAvailability } from '../../shared/availability.ts';

// Server-side source of truth for menu availability.
// Called by the checkout flow right before Order.create. The customer menu may
// evaluate client-side for display, but this function REJECTS any order for an
// item outside its window — no cached/stale availability, evaluated at request time.

export default async function(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { vendor_id, items, scheduled_for } = body;
    if (!vendor_id) return Response.json({ error: 'vendor_id required' }, { status: 400 });
    if (!Array.isArray(items) || items.length === 0) return Response.json({ valid: true, blocked: [] });

    const base44 = createClientFromRequest(req);

    const [profiles, menuItems, categories, schedules] = await Promise.all([
      base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id }),
      base44.asServiceRole.entities.MenuItem.filter({ vendor_id }),
      base44.asServiceRole.entities.Category.filter({ vendor_id }),
      base44.asServiceRole.entities.AvailabilitySchedule.filter({ vendor_id }),
    ]);

    const profile = Array.isArray(profiles) ? profiles[0] : profiles;
    const tz = profile?.vendor_timezone || 'UTC';
    const operatingHours = profile?.vendor_operating_hours;
    const pausedUntilMs = profile?.orders_paused_until ? new Date(profile.orders_paused_until).getTime() : null;

    const nowMs = Date.now();
    const scheduledForMs = scheduled_for ? new Date(scheduled_for).getTime() : null;

    const itemMap = new Map();
    for (const it of menuItems) itemMap.set(it.id, it);
    const catMap = new Map();
    for (const c of categories) catMap.set(c.id, c);
    const schedMap = new Map();
    for (const s of schedules) schedMap.set(s.id, s);

    const blocked = [];
    for (const line of items) {
      const item = itemMap.get(line.menu_item_id);
      if (!item) { blocked.push({ menu_item_id: line.menu_item_id, name: line.name || 'Item', reason: 'No longer on the menu' }); continue; }
      const category = catMap.get(item.category_id) || null;
      const scheduleItem = item.schedule_id ? schedMap.get(item.schedule_id) : null;
      const scheduleCat = category?.schedule_id ? schedMap.get(category.schedule_id) : null;

      const res = evaluateAvailability({
        item, category, scheduleItem, scheduleCat, tz, operatingHours, pausedUntilMs, nowMs, scheduledForMs,
      });

      // Available by schedule (or pre-order honoured) → ok.
      if (res.available) continue;

      // Out of schedule but pre-order allowed and a scheduled time was given that lands inside the window.
      if (res.behavior === 'preorder' && scheduledForMs) continue;

      blocked.push({
        menu_item_id: line.menu_item_id,
        name: item.name || line.name || 'Item',
        reason: res.reason,
      });
    }

    return Response.json({ valid: blocked.length === 0, blocked });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}