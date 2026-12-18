import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import {
  performCancel, performRefund, reportOrderIssue, resolveOrderIssue,
} from '../../shared/orderIssueActions.ts';

// Vendor-facing entry point for the sensitive order actions.
//
// The ACTIONS themselves (cancel, refund, raise/resolve an issue) live in
// base44/shared/orderIssueActions.ts so the POS till performs exactly the same
// money and loyalty side effects instead of a second copy of the refund maths.
// This file owns only what is specific to a vendor session: proving that the
// caller may act on this order / issue, and naming them as the actor.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { action } = body || {};

    // Fetch by id only — RLS already gates reads. Filtering by user.id breaks
    // admin-viewing-as-vendor (user.id !== order.vendor_id → false 404). Actions
    // are authorised by ownership/admin role instead.
    const resolveOrder = async (orderId: string) => {
      let orders: any[] = [];
      try { orders = await base44.entities.Order.filter({ id: orderId }); } catch { /* not visible */ }
      if (!orders.length) return null;
      const o = orders[0];
      const isOwner = o.vendor_id === user.id;
      const isAdmin = user.role === 'admin';
      return (isOwner || isAdmin) ? o : null;
    };

    const resolveIssue = async (issueId: string) => {
      const issues = await base44.entities.OrderIssue.filter({ id: issueId });
      if (!issues.length) return null;
      const issue = issues[0];
      const isOwner = issue.vendor_id === user.id;
      const isAdmin = user.role === 'admin';
      return (isOwner || isAdmin) ? issue : null;
    };

    const ctx = {
      client: base44,
      actor: {
        id: user.id,
        name: user.full_name || user.vendor_store_name || 'Staff',
        role: user.role === 'admin' ? 'admin' : 'vendor',
      },
      resolveOrder,
      resolveIssue,
      // A vendor acting on their own order IS the vendor record.
      selfVendor: user,
    };

    if (action === 'cancel') return await performCancel(ctx, body);
    if (action === 'refund') return await performRefund(ctx, body);
    if (action === 'report_issue') return await reportOrderIssue(ctx, body);
    if (action === 'resolve_issue') return await resolveOrderIssue(ctx, body);
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}