import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { reportOrderToTaxAuthority } from '../../shared/taxAuthority.ts';

// TAX AUTHORITY DISPATCHER — reports ONE sale to whichever authority the vendor
// invoices under (FBR, PRA, SRB, KPRA, BRA) and mirrors the answer into the
// order's generic tax_* fields.
//
// Called by the "FBR Invoice Reporting" workflow the moment an order becomes
// paid/delivered. The per-authority drivers (FBR today, PRA next) keep their own
// logic; this function only picks the driver — see base44/shared/taxAuthority.ts.
//
// Server-only: the bearer tokens live in the restricted VendorPaymentCredentials
// entity and are never returned to any caller.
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

    const result = await reportOrderToTaxAuthority(base44, order);
    return Response.json(result);
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}