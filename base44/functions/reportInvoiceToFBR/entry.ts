import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { reportOrderToFbr } from '../../shared/fbrReporting.ts';

// FBR DIGITAL INVOICING — reports ONE sale to FBR and stores what FBR returns.
//
// Server-only: the bearer token lives in the restricted VendorPaymentCredentials
// entity and is never returned to any caller. Called automatically by the
// "FBR Invoice Reporting" workflow the moment an order becomes paid/delivered,
// by the scheduled "FBR Invoice Retry" job (through retryFbrReporting) and by the
// admin dashboard's manual retry. All the reporting logic — including the
// sandbox validation step and the never-report-twice guard — lives in
// base44/shared/fbrReporting.ts.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.order_id || '').trim();
    if (!orderId) return Response.json({ error: 'order_id is required' }, { status: 400 });

    // Server-to-server callers (the workflow) arrive with no user; a signed-in
    // caller may only report their own vendor's order (admins may report any).
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    const order = await base44.asServiceRole.entities.Order.get(orderId)
      .catch((e: any) => (e?.status === 404 ? null : Promise.reject(e)));
    if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

    if (user && user.role !== 'admin' && user.id !== order.vendor_id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const result = await reportOrderToFbr(base44, order);
    return Response.json(result);
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}