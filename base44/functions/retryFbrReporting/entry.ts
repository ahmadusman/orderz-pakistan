import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { reportOrderToFbr } from '../../shared/fbrReporting.ts';

// FBR INVOICE RETRY — picks up sales whose FBR reporting did not finish
// ("queued" while FBR was unreachable, "failed" when FBR rejected it) and reports
// them again. On success the shared core writes the real invoice number and
// clears the provisional reference, so the next print carries FBR's number.
//
// Workflow-only job: the endpoint URL is public, so it requires an admin.
// Idempotency lives in the shared core: an order that already has
// fbr_invoice_number is never sent to FBR again.

const MAX_PER_RUN = 10;        // keeps one run well inside the 5-minute limit
const MIN_AGE_MINUTES = 10;    // never fight a report that may still be in flight
const MAX_ATTEMPTS = 5;        // stop hammering FBR with a sale it keeps rejecting

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    // Oldest-touched first, so an order that keeps failing moves to the back of
    // the queue instead of starving the others.
    const page = await base44.asServiceRole.entities.Order.filter(
      { fbr_status: { $in: ['queued', 'failed'] } },
      { sort: 'updated_date', limit: 50 }
    );
    const candidates = page?.items || [];

    const cutoff = Date.now() - MIN_AGE_MINUTES * 60 * 1000;
    const due = candidates.filter((o: any) => {
      if (!o || o.fbr_invoice_number) return false;                 // already invoiced
      if (o.status === 'cancelled') return false;                    // nothing to report
      const isSale = o.payment_status === 'paid' || o.status === 'delivered';
      if (!isSale) return false;
      const touched = new Date(o.updated_date || o.created_date || 0).getTime();
      if (!touched || touched > cutoff) return false;                // too fresh — leave it be
      const attempts = Number(o.fbr_response?.retry_attempts) || 0;
      return attempts < MAX_ATTEMPTS;
    }).slice(0, MAX_PER_RUN);

    const summary = { picked: candidates.length, due: due.length, reported: 0, failed: 0, queued: 0, skipped: 0, results: [] as any[] };

    for (const order of due) {
      const attempts = Number(order.fbr_response?.retry_attempts) || 0;
      let result: any;
      try {
        result = await reportOrderToFbr(base44, order);
      } catch (err: any) {
        console.error(`[FBR retry] order ${order.id} crashed:`, err?.message || err);
        result = { status: 'failed', reason: String(err?.message || err) };
      }

      if (result.status === 'reported') summary.reported += 1;
      else if (result.status === 'queued') summary.queued += 1;
      else if (result.status === 'failed') summary.failed += 1;
      else summary.skipped += 1;

      summary.results.push({ order_id: order.id, order_number: order.order_number, status: result.status, invoice_number: result.invoice_number || '' });

      // Count the attempt so a sale FBR will never accept stops being retried.
      if (result.status !== 'reported' && !result.skipped) {
        const fresh = await base44.asServiceRole.entities.Order.get(order.id).catch(() => null);
        if (fresh) {
          await base44.asServiceRole.entities.Order.update(order.id, {
            fbr_response: { ...(fresh.fbr_response || {}), retry_attempts: attempts + 1 },
          });
        }
      }
    }

    console.log('[FBR retry]', JSON.stringify(summary));
    return Response.json(summary);
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}