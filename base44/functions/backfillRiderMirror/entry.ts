import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { backfillRiderMirror } from '../../shared/riderMirror.ts';

// Backfill: DeliveryDispatch (in-house) is the source of truth for which rider
// has an order; Order.delivery_rider_* is its read-only mirror.
//
//   • order has a rider id but no live in-house dispatch → create the dispatch
//   • live dispatch rider ≠ the order's field              → the dispatch wins,
//                                                            mirror rewritten
//   • cancelled/failed dispatch on a non-delivered order   → mirror cleared
//   • rider 'on_delivery' with no live dispatch            → 'available'
//
// DELIVERED orders are left untouched (a delivered dispatch is history, and
// the rider line on a completed order is a record of who delivered it). No
// money, cash or status field is ever written. A second run finds nothing to
// change — idempotent.
//
// Admin only. Body: { dry_run?, limit? }
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin only' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const stats = await backfillRiderMirror(base44.asServiceRole, {
      dryRun: body?.dry_run === true,
      limit: Math.min(Math.max(Number(body?.limit) || 20000, 1), 20000),
    });

    return Response.json({ ok: true, ...stats });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}