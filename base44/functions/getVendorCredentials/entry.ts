import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Returns a vendor's payment credentials in MASKED form only. The vendor settings
// screen uses this to show "configured" indicators without ever rendering a secret.
// An admin viewing another vendor may pass `target_vendor_id` in the body.
// The PayFast Secured Key is never returned in any form — only whether one is saved.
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
      payfast_enabled: !!c.payfast_enabled,
      payfast_mode: c.payfast_mode || 'sandbox',
      payfast_merchant_id_configured: !!c.payfast_merchant_id,
      payfast_merchant_id_masked: mask(c.payfast_merchant_id),
      payfast_secured_key_configured: !!c.payfast_secured_key,
      payfast_merchant_name: c.payfast_merchant_name || '',
      // Tax authority: the province and the chosen authority are not secrets —
      // the settings screen pre-fills them so the vendor sees what is saved.
      province: c.province || '',
      tax_authority: c.tax_authority || '',
      // FBR Digital Invoicing: the registration details come back so the settings
      // form can be pre-filled; the bearer tokens are never returned — only
      // whether one is saved (the screen shows "•••• saved").
      fbr_enabled: !!c.fbr_enabled,
      fbr_mode: c.fbr_mode || 'sandbox',
      fbr_seller_ntncnic: c.fbr_seller_ntncnic || '',
      fbr_seller_strn: c.fbr_seller_strn || '',
      fbr_seller_business_name: c.fbr_seller_business_name || '',
      fbr_seller_province: c.fbr_seller_province || '',
      fbr_seller_address: c.fbr_seller_address || '',
      fbr_pos_id: c.fbr_pos_id || '',
      fbr_default_scenario_id: c.fbr_default_scenario_id || '',
      fbr_passed_scenarios: Array.isArray(c.fbr_passed_scenarios) ? c.fbr_passed_scenarios : [],
      fbr_token_sandbox_configured: !!c.fbr_token_sandbox,
      fbr_token_production_configured: !!c.fbr_token_production,
      // PRA (Punjab e-IMS): registration details come back so the form can be
      // pre-filled; the access token is never returned — only whether one is saved.
      pra_enabled: !!c.pra_enabled,
      pra_mode: c.pra_mode || 'sandbox',
      pra_pos_id: c.pra_pos_id || '',
      pra_pntn: c.pra_pntn || '',
      pra_business_name: c.pra_business_name || '',
      pra_address: c.pra_address || '',
      pra_access_token_configured: !!c.pra_access_token,
      // SRB (Sindh Revenue Board cloud POS): registration details come back so the
      // form can be pre-filled; the POS username and password are never returned —
      // only whether each is saved (the screen shows "•••• saved").
      srb_enabled: !!c.srb_enabled,
      srb_mode: c.srb_mode || 'sandbox',
      srb_pos_id: c.srb_pos_id ?? '',
      srb_ntn: c.srb_ntn || '',
      srb_business_name: c.srb_business_name || '',
      srb_rate_override: c.srb_rate_override || 'digital_8',
      srb_pos_user_configured: !!c.srb_pos_user,
      srb_pos_pass_configured: !!c.srb_pos_pass,
      // KPRA (Khyber Pakhtunkhwa Revenue Authority, RIMS): the NTN and POS ID come
      // back so the form can be pre-filled; the key is never returned — only
      // whether one is saved (the screen shows "•••• saved").
      kpra_enabled: !!c.kpra_enabled,
      kpra_ntn: c.kpra_ntn || '',
      kpra_pos_id: c.kpra_pos_id || '',
      kpra_key_configured: !!c.kpra_key,
      // BRA (Balochistan Revenue Authority): the POS ID and registration details
      // come back so the form can be pre-filled; the access token is never
      // returned — only whether one is saved (the screen shows "•••• saved").
      bra_enabled: !!c.bra_enabled,
      bra_mode: c.bra_mode || 'sandbox',
      bra_pos_id: c.bra_pos_id || '',
      bra_ntn: c.bra_ntn || '',
      bra_business_name: c.bra_business_name || '',
      bra_address: c.bra_address || '',
      bra_access_token_configured: !!c.bra_access_token,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}