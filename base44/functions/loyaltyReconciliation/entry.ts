import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { reconcileLoyalty } from '../../shared/loyaltyReconcile.ts';

// LOYALTY RECONCILIATION (platform admin) — the audit of the points cache.
//
// CustomerLoyalty.total_points is a CACHE that the earn, redeem, expire,
// clawback and manual-adjustment paths keep in lockstep with the
// LoyaltyTransaction ledger. This function compares them per wallet and can
// repair the cache. The scan, the drift comparison and the guarded repair all
// live in base44/shared/loyaltyReconcile.ts, so the vendor's own audit screen
// (functions/manageLoyaltyAdmin) runs the exact same logic — this endpoint only
// adds the platform-admin authorisation and the optional all-vendor scope.
//
// Admin-only: the caller's role is verified here, server-side. The vendor
// screen authorises its own scope in manageLoyaltyAdmin.

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });

    const report = await reconcileLoyalty(base44, {
      vendor_id: typeof body?.vendor_id === 'string' && body.vendor_id ? body.vendor_id : null,
      mode: body?.mode === 'repair' ? 'repair' : 'report',
      limit: body?.limit,
      actor: { id: user.id, name: user.full_name || user.email || '' },
    });

    return Response.json({ ok: true, ...report });
  } catch (error) {
    console.error('loyaltyReconciliation error:', error);
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}