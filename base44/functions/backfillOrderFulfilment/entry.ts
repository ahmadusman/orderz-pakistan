import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { fulfilmentOf } from '../../shared/fulfilment.ts';

// Backfill: Order.delivery_type = fulfilmentOf(Order.order_type).
//
// The mirror is DERIVED, so this only rewrites rows whose stored mirror
// disagrees with the canonical order_type — including the invalid 'counter'
// values kiosk sales used to write, and rows where the mirror is missing. It
// never touches order_type, money or status, and a second run finds nothing to
// change (idempotent).
//
// Admin only. Body: { vendor_id?, dry_run?, limit? }
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin only' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const dryRun = body?.dry_run === true;
    const limit = Math.min(Math.max(Number(body?.limit) || 5000, 1), 20000);
    const query = body?.vendor_id ? { vendor_id: body.vendor_id } : {};

    const stats = {
      dry_run: dryRun,
      scanned: 0,
      changed: 0,
      unchanged: 0,
      // Rows with no order_type at all: there is nothing to derive from, so
      // they are counted and reported, never guessed at.
      missing_order_type: 0,
      samples: [] as any[],
    };

    const PAGE = 200;
    let skip = 0;
    let hasMore = true;
    while (hasMore && stats.scanned < limit) {
      const page: any[] = await base44.asServiceRole.entities.Order.filter(
        query,
        '-created_date',
        PAGE,
        skip
      );
      hasMore = page.length === PAGE;
      skip += page.length;
      for (const o of page) {
        if (stats.scanned >= limit) break;
        stats.scanned += 1;
        if (!o.order_type) {
          stats.missing_order_type += 1;
          continue;
        }
        const expected = fulfilmentOf(o.order_type);
        if (o.delivery_type === expected) {
          stats.unchanged += 1;
          continue;
        }
        if (stats.samples.length < 10) {
          stats.samples.push({
            id: o.id,
            order_number: o.order_number || null,
            order_type: o.order_type,
            from: o.delivery_type ?? null,
            to: expected,
          });
        }
        stats.changed += 1;
        if (!dryRun) {
          await base44.asServiceRole.entities.Order.update(o.id, { delivery_type: expected });
        }
      }
    }

    return Response.json({ ok: true, ...stats });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}