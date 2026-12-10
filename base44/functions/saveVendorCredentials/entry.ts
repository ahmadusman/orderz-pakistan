import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Writes a vendor's payment SECRETS to the restricted VendorPaymentCredentials entity.
// Only provided, non-empty fields are written — an empty/blank input means "leave the
// existing secret untouched" (the settings screen shows secrets masked, never pre-filled).
// Pass `clear_fields: ['moneris_api_key', ...]` to explicitly remove a secret.
// Returns the new masked state.
function mask(v) { return v ? '••••' + v.slice(-4) : ''; }

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const targetId = (user.role === 'admin' && body?.target_vendor_id) ? body.target_vendor_id : user.id;

    const update: any = {};
    if (body.moneris_api_key) update.moneris_api_key = String(body.moneris_api_key).trim();
    if (body.moneris_store_id) update.moneris_store_id = String(body.moneris_store_id).trim();
    if (body.foodhub_api_key) update.foodhub_api_key = String(body.foodhub_api_key).trim();

    // PayFast credentials — secrets stay in this entity only. The enable flag and the
    // environment are always written (they are what the checkout path reads); the
    // credential values are written only when the vendor typed a new one.
    if (typeof body.payfast_enabled === 'boolean') update.payfast_enabled = body.payfast_enabled;
    if (body.payfast_mode === 'sandbox' || body.payfast_mode === 'live') update.payfast_mode = body.payfast_mode;
    if (body.payfast_merchant_id) update.payfast_merchant_id = String(body.payfast_merchant_id).trim();
    if (body.payfast_secured_key) update.payfast_secured_key = String(body.payfast_secured_key).trim();
    if (body.payfast_merchant_name) update.payfast_merchant_name = String(body.payfast_merchant_name).trim();

    if (Array.isArray(body.clear_fields)) {
      for (const f of body.clear_fields) {
        if (['moneris_api_key', 'moneris_store_id', 'foodhub_api_key', 'payfast_merchant_id', 'payfast_secured_key'].includes(f)) {
          update[f] = '';
        }
      }
    }

    const existing = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: targetId });
    let record;
    if (existing.length) {
      record = await base44.asServiceRole.entities.VendorPaymentCredentials.update(existing[0].id, update);
    } else {
      record = await base44.asServiceRole.entities.VendorPaymentCredentials.create({ vendor_id: targetId, ...update });
    }

    return Response.json({
      moneris_api_key_configured: !!record?.moneris_api_key,
      moneris_api_key_masked: mask(record?.moneris_api_key),
      moneris_store_id_configured: !!record?.moneris_store_id,
      moneris_store_id_masked: mask(record?.moneris_store_id),
      foodhub_api_key_configured: !!record?.foodhub_api_key,
      foodhub_api_key_masked: mask(record?.foodhub_api_key),
      payfast_enabled: !!record?.payfast_enabled,
      payfast_mode: record?.payfast_mode || 'sandbox',
      payfast_merchant_id_configured: !!record?.payfast_merchant_id,
      payfast_merchant_id_masked: mask(record?.payfast_merchant_id),
      payfast_secured_key_configured: !!record?.payfast_secured_key,
      payfast_merchant_name: record?.payfast_merchant_name || '',
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}