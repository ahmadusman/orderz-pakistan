import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { reportOrderToKpra } from '../../shared/kpraReporting.ts';

// KPRA (Khyber Pakhtunkhwa Revenue Authority, RIMS live API) — reports ONE sale
// to KPRA and stores what KPRA returns.
//
// Server-only: the KPRA key is confidential and lives in the restricted
// VendorPaymentCredentials entity; it is never returned to any caller. Normally
// reached through reportInvoiceToTaxAuthority (the dispatcher) when the vendor
// invoices under KPRA; it can also be called directly for a single order. All
// the reporting logic — the invoice payload, the never-report-twice guard and
// the generic tax_* writes — lives in base44/shared/kpraReporting.ts.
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

    const result = await reportOrderToKpra(base44, order);
    return Response.json(result);
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}