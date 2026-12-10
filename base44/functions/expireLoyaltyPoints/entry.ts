import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { expireLoyaltyPoints } from '../../shared/loyaltyExpiry.ts';

// LOYALTY POINTS EXPIRY — the scheduled ageing run (base44/workflows/Loyalty
// Points Expiry.jsonc calls this nightly), and a manual backfill for an admin.
//
// Points age out per wallet against the vendor's own points_expiry_days, using
// the FIFO policy documented in base44/shared/loyaltyExpiry.ts: what a customer
// spent first is what expires first, the amount is re-derived from the
// LoyaltyTransaction ledger on every run, and the 'expired' row this run writes
// is what stops the next run from taking the same points again.
//
// Admin-only: the workflow runs as its creator (an admin), and nothing else may
// trigger a balance movement here. The whole sweep runs server-side on the
// service role, paged, so no wallet collection is ever pulled into a request.
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });

    const summary = await expireLoyaltyPoints(base44, {
      vendor_id: typeof body?.vendor_id === 'string' && body.vendor_id ? body.vendor_id : null,
      // Evaluation clock — defaults to now. Only shifts which points are old
      // enough; it can never move a balance beyond the ledger's own credits.
      now_ms: Number(body?.now_ms) > 0 ? Number(body.now_ms) : undefined,
      max_wallets: Number(body?.max_wallets) || 2000,
    });

    return Response.json({ ok: true, ...summary });
  } catch (error) {
    console.error('expireLoyaltyPoints error:', error);
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}