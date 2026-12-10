/**
 * Square order-push sync — v1. Queued/retry/visibility model for mirroring
 * PAID OrderFlow orders into the vendor's Square account as COMPLETED records.
 *
 * Called from:
 *   - the "Square Order Push Enqueue" workflow (Order entity trigger) → enqueue
 *   - the "Square Order Push Drain" workflow (every 5 minutes) → drain
 *   - the vendor's Square integration page → retry / drain (vendor-authenticated)
 *
 * The push NEVER blocks or fails a customer order: enqueue only records a job,
 * and drain failures are stored on the job and retried with backoff.
 */
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { getAccessToken, pushCompletedOrderRecord } from '../../shared/squareClient.ts';
import { shouldMirrorPaidOrderToSquare } from '../../shared/squareCheckoutCore.ts';

// Backoff minutes after attempt N (index attempts-1, capped at the last value).
const BACKOFF_MINUTES = [5, 15, 60, 360, 1440];
const MAX_ATTEMPTS = 10;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    // Vendor identity when called from the app UI; absent when called by workflows.
    let userId = null;
    try {
      const me = await base44.auth.me();
      userId = me?.id || null;
    } catch (_) {
      userId = null;
    }
    const svc = base44.asServiceRole;

    async function attemptJob(svcClient, job) {
      const integration = (await svcClient.entities.ThirdPartyIntegration.filter({
        vendor_id: job.vendor_id, integration_type: 'square_pos',
      }))[0];

      const credsOk = integration
        && integration.status === 'connected'
        && !!integration.credentials?.location_id
        && !!integration.credentials?.access_token;
      if (!credsOk) {
        // Park, don't fail: a reconnect re-queues these automatically.
        if (job.status !== 'disconnected') {
          await svcClient.entities.SquareSyncJob.update(job.id, {
            status: 'disconnected',
            last_error: 'Square is not connected',
          });
        }
        return { status: 'disconnected' };
      }

      try {
        const token = await getAccessToken(svcClient, integration);
        const order = await svcClient.entities.Order.get(job.order_id);
        const profile = (await svcClient.entities.PublicVendorProfile.filter({ vendor_id: job.vendor_id }))[0];
        const currency = profile?.vendor_currency || 'USD';
        const result = await pushCompletedOrderRecord(token, integration, order, currency);
        await svcClient.entities.SquareSyncJob.update(job.id, {
          status: 'synced',
          square_order_id: result.square_order_id,
          synced_at: new Date().toISOString(),
          last_error: null,
        });
        await svcClient.entities.ThirdPartyIntegration.update(integration.id, {
          last_sync: new Date().toISOString(),
          stats: {
            ...(integration.stats || {}),
            orders_synced: (integration.stats?.orders_synced || 0) + 1,
            last_order_id: job.order_id,
          },
        });
        return { status: 'synced' };
      } catch (err) {
        const attempts = (job.attempts || 0) + 1;
        const ageMs = Date.now() - Date.parse(job.created_date);
        const terminal = attempts >= MAX_ATTEMPTS || ageMs > MAX_AGE_MS;
        await svcClient.entities.SquareSyncJob.update(job.id, terminal
          ? { status: 'failed', attempts, last_error: err.message }
          : {
              attempts,
              last_error: err.message,
              next_attempt_at: new Date(
                Date.now() + BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)] * 60 * 1000
              ).toISOString(),
            });
        return { status: terminal ? 'failed' : 'retry_scheduled', error: err.message };
      }
    }

    // ── enqueue: called by the Order-entity workflow when an order is paid ───
    if (action === 'enqueue') {
      const orderId = body?.order_id;
      if (!orderId) return Response.json({ error: 'order_id required' }, { status: 400 });
      const order = await svc.entities.Order.get(orderId).catch(() => null);
      if (!order || order.refund_status === 'full' || !shouldMirrorPaidOrderToSquare(order)) {
        // shouldMirrorPaidOrderToSquare also refuses orders paid THROUGH Square:
        // that sale already exists in Square as a real card payment, so an
        // EXTERNAL mirror would double-count it.
        return Response.json({ success: true, enqueued: false });
      }
      // Only vendors who have a Square integration row configured are mirrored.
      const integration = (await svc.entities.ThirdPartyIntegration.filter({
        vendor_id: order.vendor_id, integration_type: 'square_pos',
      }))[0];
      if (!integration) return Response.json({ success: true, enqueued: false });

      const existing = await svc.entities.SquareSyncJob.filter({ order_id: order.id });
      if (existing.length) return Response.json({ success: true, enqueued: false });

      const connected = integration.status === 'connected' && !!integration.credentials?.location_id;
      await svc.entities.SquareSyncJob.create({
        vendor_id: order.vendor_id,
        order_id: order.id,
        order_number: order.order_number || '',
        status: connected ? 'queued' : 'disconnected',
        attempts: 0,
        ...(connected ? { next_attempt_at: new Date().toISOString() } : { last_error: 'Square is not connected' }),
      });
      return Response.json({ success: true, enqueued: true });
    }

    // ── drain: process due queued jobs (scheduled workflow or vendor retry-all) ──
    if (action === 'drain') {
      // Scoped ONLY by an explicit flag. The scheduler invokes this with a
      // system/admin identity — identity-based scoping made those runs match
      // zero jobs and report success while a backlog sat untouched.
      const vendorScoped = !!(body?.vendor_scoped && userId);
      const query = vendorScoped ? { vendor_id: userId, status: 'queued' } : { status: 'queued' };
      const jobs = await svc.entities.SquareSyncJob.filter(query, 'created_date', 100);
      const now = Date.now();
      const due = jobs.filter(j => {
        if (!j.next_attempt_at) return true;
        const t = Date.parse(j.next_attempt_at);
        return Number.isNaN(t) || t <= now; // unparsable gate = due now, never a stuck job
      });
      const results = { processed: 0, synced: 0, failed: 0, retry_scheduled: 0, disconnected: 0 };
      for (const job of due) {
        const r = await attemptJob(svc, job);
        results.processed++;
        results[r.status] = (results[r.status] || 0) + 1;
      }
      // Never a silent no-op: due jobs are always attempted above, so a run
      // that leaves a non-empty queue untouched is a regression signature —
      // make it visible in the function logs instead of reporting plain ok.
      if (jobs.length > 0 && results.processed === 0) {
        console.warn(`[squareOrderSync] drain processed 0 of ${jobs.length} queued jobs — no job was due (earliest retry: ${jobs.map(j => j.next_attempt_at).filter(Boolean).sort()[0] || 'unknown'})`);
      }
      return Response.json({ success: true, ...results });
    }

    // ── retry: vendor requeues one failed/disconnected job and attempts it now ──
    if (action === 'retry') {
      if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const job = await svc.entities.SquareSyncJob.get(body?.job_id).catch(() => null);
      if (!job) return Response.json({ error: 'Job not found' }, { status: 404 });
      if (job.vendor_id !== userId) return Response.json({ error: 'Forbidden' }, { status: 403 });
      if (job.status === 'synced') return Response.json({ success: true, status: 'synced' });
      await svc.entities.SquareSyncJob.update(job.id, {
        status: 'queued',
        next_attempt_at: new Date().toISOString(),
      });
      const fresh = await svc.entities.SquareSyncJob.get(job.id);
      const r = await attemptJob(svc, fresh);
      return Response.json({ success: true, ...r });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}