import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { channelOf, legacySourceFor } from '../../shared/orderChannel.ts';

// Backfill: Order.source (canonical) and Order.order_source (derived mirror).
//
// 1. A row with no source (or 'unknown') whose legacy order_source names a
//    real channel gets that channel: counter → pos, kiosk → kiosk,
//    table → table_ordering. Legacy 'online' cannot be split into web_menu /
//    mobile_app / whatsapp, so it is left unknown — honest, never guessed.
// 2. The mirror is rewritten wherever it disagrees with legacySourceFor(source).
//
// Never touches money, status or anything else. A second run finds nothing to
// change (idempotent).
//
// Admin only. Body: { vendor_id?, dry_run?, limit? }
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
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
      source_set: 0,
      mirror_fixed: 0,
      unchanged: 0,
      // Legacy 'online' rows with no structured channel: nothing to derive, so
      // they stay 'unknown' and are counted rather than guessed at.
      still_unknown: 0,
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

        // The canonical channel this row SHOULD carry, derived only where the
        // stored value cannot answer (missing / 'unknown').
        const resolved = channelOf(o);
        const mirror = legacySourceFor(resolved);
        const patch: any = {};

        if (resolved === 'unknown') {
          stats.still_unknown += 1;
        } else if (resolved !== o.source) {
          patch.source = resolved;
          stats.source_set += 1;
        }
        if (o.order_source !== mirror) {
          patch.order_source = mirror;
          stats.mirror_fixed += 1;
        }

        if (Object.keys(patch).length === 0) {
          stats.unchanged += 1;
          continue;
        }
        if (stats.samples.length < 10) {
          stats.samples.push({
            id: o.id,
            order_number: o.order_number || null,
            from: { source: o.source ?? null, order_source: o.order_source ?? null },
            to: { source: patch.source ?? o.source ?? null, order_source: patch.order_source ?? o.order_source ?? null },
          });
        }
        if (!dryRun) {
          await base44.asServiceRole.entities.Order.update(o.id, patch);
        }
      }
    }

    return Response.json({ ok: true, ...stats });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}