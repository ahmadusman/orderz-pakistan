// WHO HAS THE ORDER — DeliveryDispatch is the source of truth.
//
// An in-house DeliveryDispatch (partner 'in_house', active status) is the
// record of which rider holds an order. Order.delivery_rider_id / _name /
// _phone is a READ-ONLY MIRROR projected from that dispatch, always written as
// a set of three: an id-only stamp renders as "no rider" on receipts, the
// rider app and the orders panel, and tests/riderFieldConsistency.test.js
// fails any write that splits them.
//
// delivery_location is the CUSTOMER dropoff, never a rider field — untouched
// here. Cash / rider-float fields on the Order are also untouched: money is a
// separate pass.
//
// Every rider write goes through this file: the server assign path
// (shared/riderAssign.ts — used by the dashboard, the rider gate and the POS
// till), cancel / switch-to-pickup / failed dispatch
// (releaseInHouseDispatch) and the idempotent backfill. A partner (Uber
// Direct) courier leaves the mirror EMPTY — the partner dispatch carries its
// own driver_info instead.

export const IN_HOUSE_ACTIVE_STATUSES = [
  'quote_requested',
  'quote_received',
  'dispatched',
  'driver_assigned',
  'picked_up',
  'in_transit',
];

export const DISPATCH_DEAD_STATUSES = ['delivered', 'cancelled', 'failed'];

export function isInHouseDispatch(dispatch: any): boolean {
  return !!dispatch && dispatch.partner === 'in_house';
}

export function isActiveDispatch(dispatch: any): boolean {
  return !!dispatch && !DISPATCH_DEAD_STATUSES.includes(dispatch.status);
}

export function isActiveInHouseDispatch(dispatch: any): boolean {
  return isInHouseDispatch(dispatch) && isActiveDispatch(dispatch);
}

// The live in-house dispatch among `dispatches` (newest first), or null.
// Partner dispatches are ignored on purpose: an in-house assignment must never
// overwrite a live Uber dispatch, and a partner courier has no in-house rider.
export function activeInHouseDispatch(dispatches: any[]): any | null {
  return (dispatches || [])
    .filter(isActiveInHouseDispatch)
    .sort((a, b) => new Date(b.created_date || 0).getTime() - new Date(a.created_date || 0).getTime())[0] || null;
}

// A dispatch query that can only ever see the in-house lane. Every dispatch
// lookup on the assign path uses this, so a cancelled/failed row is never
// revived and a partner dispatch is never adopted.
export const IN_HOUSE_DISPATCH_QUERY = {
  partner: 'in_house',
  status: { $in: IN_HOUSE_ACTIVE_STATUSES },
};

async function riderById(client: any, vendorId: string, riderId: string): Promise<any | null> {
  if (!riderId) return null;
  try {
    const rows = await client.entities.DeliveryRider.filter({ id: riderId, vendor_id: vendorId });
    return rows[0] || null;
  } catch {
    return null;
  }
}

// Project the dispatch's rider onto the order — id, name and phone together.
// The name comes from the roster (the dispatch's rider_name is a snapshot that
// may predate a rename); the phone only exists on the roster.
export async function applyRiderMirror(client: any, orderId: string, dispatch: any): Promise<any | null> {
  if (!orderId) return null;
  // Partner courier: the mirror stays empty.
  if (!isInHouseDispatch(dispatch) || !dispatch?.rider_id) {
    await clearRiderMirror(client, orderId);
    return null;
  }
  const rider = await riderById(client, dispatch.vendor_id, dispatch.rider_id);
  const patch = {
    delivery_rider_id: dispatch.rider_id,
    delivery_rider_name: rider?.name || dispatch.rider_name || '',
    delivery_rider_phone: rider?.phone || '',
  };
  await client.entities.Order.update(orderId, patch);
  return patch;
}

export async function clearRiderMirror(client: any, orderId: string): Promise<void> {
  if (!orderId) return;
  await client.entities.Order.update(orderId, {
    delivery_rider_id: null,
    delivery_rider_name: null,
    delivery_rider_phone: null,
  });
}

// Put a rider back on the floor — but only when no OTHER live in-house dispatch
// still holds them. Releasing a rider who is out on a second order would let
// them be double-assigned.
export async function releaseRiderIfIdle(client: any, vendorId: string, riderId: string): Promise<boolean> {
  if (!riderId) return false;
  const others = await client.entities.DeliveryDispatch.filter({
    rider_id: riderId,
    vendor_id: vendorId,
    ...IN_HOUSE_DISPATCH_QUERY,
  }).catch(() => []);
  if ((others || []).length > 0) return false;
  await client.entities.DeliveryRider.update(riderId, { current_status: 'available' }).catch(() => {});
  return true;
}

// Cancel the order's live in-house dispatch, release its rider and empty the
// mirror — the ONE teardown used by cancel, switch-to-pickup and a failed
// partner dispatch. Delivered orders are never touched (a delivered dispatch
// is history, not a live assignment).
export async function releaseInHouseDispatch(
  client: any,
  { vendorId, orderId, reason }: { vendorId: string; orderId: string; reason?: string }
): Promise<{ cancelled: number; released: string[] }> {
  if (!orderId) return { cancelled: 0, released: [] };
  const live = await client.entities.DeliveryDispatch.filter({
    order_id: orderId,
    vendor_id: vendorId,
    ...IN_HOUSE_DISPATCH_QUERY,
  }).catch(() => []);

  const released: string[] = [];
  for (const dispatch of live || []) {
    await client.entities.DeliveryDispatch.update(dispatch.id, {
      status: 'cancelled',
      notes: reason || 'Assignment released',
    }).catch(() => {});
    if (dispatch.rider_id && await releaseRiderIfIdle(client, vendorId, dispatch.rider_id)) {
      released.push(dispatch.rider_id);
    }
  }
  await clearRiderMirror(client, orderId);
  return { cancelled: (live || []).length, released };
}

// Delivery FINISHED: close the order's live in-house dispatch (history) and put
// its rider back on the floor, counting the delivery. Idempotent — if the
// dispatch is already dead (e.g. the rider app's mark_delivered already closed
// it) there is nothing live, so this does nothing and never double-counts. The
// mirror is left as-is: a delivered order keeps its rider stamp as history.
export async function completeInHouseDispatch(
  client: any,
  { vendorId, orderId }: { vendorId: string; orderId: string }
): Promise<{ completed: number; released: string[] }> {
  if (!orderId) return { completed: 0, released: [] };
  const live = await client.entities.DeliveryDispatch.filter({
    order_id: orderId,
    vendor_id: vendorId,
    ...IN_HOUSE_DISPATCH_QUERY,
  }).catch(() => []);

  const released: string[] = [];
  for (const dispatch of live || []) {
    await client.entities.DeliveryDispatch.update(dispatch.id, {
      status: 'delivered',
      actual_delivery_time: new Date().toISOString(),
    }).catch(() => {});
    if (dispatch.rider_id) {
      // Count the delivery, then free the rider (releaseRiderIfIdle confirms no
      // OTHER live order still holds them before flipping to 'available').
      try {
        const rows = await client.entities.DeliveryRider.filter({ id: dispatch.rider_id, vendor_id: vendorId });
        const rider = rows[0];
        if (rider) {
          await client.entities.DeliveryRider.update(rider.id, {
            total_deliveries: (rider.total_deliveries || 0) + 1,
          }).catch(() => {});
        }
      } catch { /* ignore: counting must never block the release */ }
      if (await releaseRiderIfIdle(client, vendorId, dispatch.rider_id)) {
        released.push(dispatch.rider_id);
      }
    }
  }
  return { completed: (live || []).length, released };
}

// ── BACKFILL (idempotent) ───────────────────────────────────────────────────
// Brings existing data onto the dispatch-is-truth model. Never touches money,
// status or delivered orders; a second run finds nothing to change.
//
//   • rider id on the order but no live dispatch  → create the in-house dispatch
//   • live dispatch rider ≠ order field           → the DISPATCH wins, mirror rewritten
//   • cancelled/failed dispatch, non-delivered    → mirror cleared
//   • rider 'on_delivery' with no live dispatch   → 'available'
export async function backfillRiderMirror(
  client: any,
  { dryRun = false, limit = 20000 }: { dryRun?: boolean; limit?: number } = {}
) {
  const stats = {
    dry_run: dryRun,
    scanned: 0,
    dispatch_created: 0,
    mirror_rewritten: 0,
    mirror_cleared: 0,
    riders_released: 0,
    delivered_untouched: 0,
    unchanged: 0,
    samples: [] as any[],
  };

  const page = async (entity: string, query: any, cap: number) => {
    const out: any[] = [];
    const SIZE = 200;
    let skip = 0;
    while (out.length < cap) {
      // `client` is already the elevated client (asServiceRole) — the backfill
      // must read across every vendor.
      const rows: any[] = await client.entities[entity].filter(query, '-created_date', SIZE, skip);
      out.push(...rows);
      if (rows.length < SIZE) break;
      skip += rows.length;
    }
    return out;
  };

  const riders = await page('DeliveryRider', {}, limit);
  const dispatches = await page('DeliveryDispatch', {}, limit * 2);
  const byOrder = new Map<string, any[]>();
  for (const d of dispatches) {
    if (!d?.order_id) continue;
    const list = byOrder.get(d.order_id) || [];
    list.push(d);
    byOrder.set(d.order_id, list);
  }

  const orders = await page('Order', {}, limit);
  const liveRiderIds = new Set<string>();

  for (const order of orders) {
    stats.scanned += 1;
    if (order.status === 'delivered') {
      stats.delivered_untouched += 1;
      continue;
    }

    const all = byOrder.get(order.id) || [];
    let live = activeInHouseDispatch(all);
    if (live?.rider_id) liveRiderIds.add(live.rider_id);

    const patch: any = {};

    if (!live && order.delivery_rider_id) {
      // A rider is on the order but nothing records the assignment: give it a
      // real dispatch, so the board, the roster and the teardown paths all see it.
      const rider = riders.find((r) => r.id === order.delivery_rider_id) || null;
      if (rider) {
        const data = {
          vendor_id: order.vendor_id,
          rider_id: rider.id,
          rider_name: rider.name,
          order_id: order.id,
          order_number: order.order_number,
          partner: 'in_house',
          status: 'driver_assigned',
          pickup_address: order.customer_address || '',
          dropoff_address: order.customer_address || '',
          customer_name: order.customer_name || '',
          customer_phone: order.customer_phone || '',
        };
        if (!dryRun) {
          const created = await client.entities.DeliveryDispatch.create(data);
          live = created;
          liveRiderIds.add(rider.id);
        } else {
          live = data;
          liveRiderIds.add(rider.id);
        }
        stats.dispatch_created += 1;
        if (stats.samples.length < 10) {
          stats.samples.push({ order_id: order.id, order_number: order.order_number, created_dispatch_for: rider.id });
        }
      }
    }

    if (live?.rider_id) {
      // The dispatch is the truth: rewrite the mirror when it disagrees.
      const rider = riders.find((r) => r.id === live.rider_id) || null;
      const name = rider?.name || live.rider_name || '';
      const phone = rider?.phone || '';
      if (order.delivery_rider_id !== live.rider_id) {
        patch.delivery_rider_id = live.rider_id;
        stats.mirror_rewritten += 1;
      }
      if ((order.delivery_rider_name || '') !== name) patch.delivery_rider_name = name;
      if ((order.delivery_rider_phone || '') !== phone) patch.delivery_rider_phone = phone;
    } else if (order.delivery_rider_id || order.delivery_rider_name || order.delivery_rider_phone) {
      // No live in-house assignment (never one, or a cancelled/failed one):
      // the order is not with a rider, so the mirror must not say it is.
      patch.delivery_rider_id = null;
      patch.delivery_rider_name = null;
      patch.delivery_rider_phone = null;
      stats.mirror_cleared += 1;
    }

    if (Object.keys(patch).length === 0) {
      stats.unchanged += 1;
      continue;
    }
    if (stats.samples.length < 10) {
      stats.samples.push({
        order_id: order.id,
        order_number: order.order_number,
        from: {
          id: order.delivery_rider_id ?? null,
          name: order.delivery_rider_name ?? null,
          phone: order.delivery_rider_phone ?? null,
        },
        to: patch,
      });
    }
    if (!dryRun) await client.entities.Order.update(order.id, patch);
  }

  // A rider marked out on a delivery that no longer exists is stuck forever —
  // nothing else would ever free them.
  for (const rider of riders) {
    if (rider.current_status !== 'on_delivery' || liveRiderIds.has(rider.id)) continue;
    stats.riders_released += 1;
    if (!dryRun) {
      await client.entities.DeliveryRider.update(rider.id, { current_status: 'available' }).catch(() => {});
    }
  }

  return stats;
}