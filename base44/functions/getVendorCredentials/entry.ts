import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Returns a vendor's payment credentials in MASKED form only. The vendor settings
// screen uses this to show "configured" indicators without ever rendering a secret.
// An admin viewing another vendor may pass `target_vendor_id` in the body.
function mask(v) { return v ? '••••' + v.slice(-4) : ''; }

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const targetId = (user.role === 'admin' && body?.target_vendor_id) ? body.target_vendor_id : user.id;

    const creds = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: targetId });
    const c: any = creds[0] || {};

    return Response.json({
      moneris_api_key_configured: !!c.moneris_api_key,
      moneris_api_key_masked: mask(c.moneris_api_key),
      moneris_store_id_configured: !!c.moneris_store_id,
      moneris_store_id_masked: mask(c.moneris_store_id),
      foodhub_api_key_configured: !!c.foodhub_api_key,
      foodhub_api_key_masked: mask(c.foodhub_api_key),
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}