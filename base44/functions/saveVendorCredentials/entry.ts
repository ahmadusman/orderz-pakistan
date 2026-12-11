import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { defaultAuthorityForProvince } from '../../shared/taxAuthority.ts';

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

    // FBR Digital Invoicing — tax reporting credentials. The two bearer tokens are
    // secrets (written only when a new one is typed); the registration details are
    // private vendor data written whenever supplied, so clearing a field sticks.
    if (typeof body.fbr_enabled === 'boolean') update.fbr_enabled = body.fbr_enabled;
    if (body.fbr_mode === 'sandbox' || body.fbr_mode === 'production') update.fbr_mode = body.fbr_mode;
    for (const key of ['fbr_seller_ntncnic', 'fbr_seller_strn', 'fbr_seller_business_name', 'fbr_seller_province', 'fbr_seller_address', 'fbr_pos_id', 'fbr_default_scenario_id']) {
      if (body[key] !== undefined) update[key] = String(body[key] || '').trim();
    }
    if (body.fbr_token_sandbox) update.fbr_token_sandbox = String(body.fbr_token_sandbox).trim();
    if (body.fbr_token_production) update.fbr_token_production = String(body.fbr_token_production).trim();

    // FBR sandbox checklist — the scenario ids the vendor recorded as passed.
    // Normalised (upper-case, de-duplicated) so the same scenario is never
    // recorded twice.
    if (Array.isArray(body.fbr_passed_scenarios)) {
      const seen = new Set<string>();
      const rows: any[] = [];
      for (const raw of body.fbr_passed_scenarios) {
        const id = String(raw?.scenario_id ?? raw ?? '').trim().toUpperCase();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        rows.push({ scenario_id: id, recorded_at: String(raw?.recorded_at || '') || new Date().toISOString() });
        if (rows.length >= 100) break;
      }
      update.fbr_passed_scenarios = rows;
    }

    // Tax authority (FBR / PRA / SRB / KPRA / BRA) — the province decides the
    // default authority, an explicit choice overrides it. Stored here, never on
    // the public profile: the reporting driver and the checkout rate read it
    // server-side only.
    if (body.province !== undefined || body.tax_authority !== undefined) {
      const province = body.province !== undefined ? String(body.province || '').trim() : '';
      if (body.province !== undefined) update.province = province;
      const chosen = String(body.tax_authority || '').trim().toLowerCase();
      if (['fbr', 'pra', 'srb', 'kpra', 'bra', 'none'].includes(chosen)) update.tax_authority = chosen;
      else if (province) update.tax_authority = defaultAuthorityForProvince(province);
    }

    // PRA (Punjab e-IMS) — POS id and registration details are private vendor data
    // written whenever supplied (so clearing a field sticks); the access token is a
    // secret written only when a new one is typed.
    if (typeof body.pra_enabled === 'boolean') update.pra_enabled = body.pra_enabled;
    if (body.pra_mode === 'sandbox' || body.pra_mode === 'production') update.pra_mode = body.pra_mode;
    for (const key of ['pra_pos_id', 'pra_pntn', 'pra_business_name', 'pra_address']) {
      if (body[key] !== undefined) update[key] = String(body[key] || '').trim();
    }
    if (body.pra_access_token) update.pra_access_token = String(body.pra_access_token).trim();

    // SRB (Sindh Revenue Board cloud POS) — the POS id, NTN, business name and
    // rate choice are private vendor data written whenever supplied (so clearing a
    // field sticks); the POS username and password are secrets written only when a
    // new one is typed.
    if (typeof body.srb_enabled === 'boolean') update.srb_enabled = body.srb_enabled;
    if (body.srb_mode === 'sandbox' || body.srb_mode === 'production') update.srb_mode = body.srb_mode;
    if (body.srb_pos_id !== undefined) {
      const posId = Number(body.srb_pos_id);
      update.srb_pos_id = Number.isFinite(posId) && posId > 0 ? posId : null;
    }
    for (const key of ['srb_ntn', 'srb_business_name']) {
      if (body[key] !== undefined) update[key] = String(body[key] || '').trim();
    }
    if (body.srb_rate_override === 'digital_8' || body.srb_rate_override === 'standard_15') {
      update.srb_rate_override = body.srb_rate_override;
    }
    if (body.srb_pos_user) update.srb_pos_user = String(body.srb_pos_user).trim();
    if (body.srb_pos_pass) update.srb_pos_pass = String(body.srb_pos_pass).trim();

    // KPRA (Khyber Pakhtunkhwa Revenue Authority, RIMS) — the NTN and POS ID are
    // private vendor data written whenever supplied (so clearing a field sticks);
    // the key is a secret written only when a new one is typed.
    if (typeof body.kpra_enabled === 'boolean') update.kpra_enabled = body.kpra_enabled;
    for (const key of ['kpra_ntn', 'kpra_pos_id']) {
      if (body[key] !== undefined) update[key] = String(body[key] || '').trim();
    }
    if (body.kpra_key) update.kpra_key = String(body.kpra_key).trim();

    // BRA (Balochistan Revenue Authority) — the POS ID and registration details
    // are private vendor data written whenever supplied (so clearing a field
    // sticks); the access token is a secret written only when a new one is typed.
    if (typeof body.bra_enabled === 'boolean') update.bra_enabled = body.bra_enabled;
    if (body.bra_mode === 'sandbox' || body.bra_mode === 'production') update.bra_mode = body.bra_mode;
    for (const key of ['bra_pos_id', 'bra_ntn', 'bra_business_name', 'bra_address']) {
      if (body[key] !== undefined) update[key] = String(body[key] || '').trim();
    }
    if (body.bra_access_token) update.bra_access_token = String(body.bra_access_token).trim();

    if (Array.isArray(body.clear_fields)) {
      for (const f of body.clear_fields) {
        if (['moneris_api_key', 'moneris_store_id', 'foodhub_api_key', 'payfast_merchant_id', 'payfast_secured_key', 'fbr_token_sandbox', 'fbr_token_production', 'pra_access_token', 'srb_pos_user', 'srb_pos_pass', 'kpra_key', 'bra_access_token'].includes(f)) {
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
      province: record?.province || '',
      tax_authority: record?.tax_authority || '',
      fbr_enabled: !!record?.fbr_enabled,
      fbr_mode: record?.fbr_mode || 'sandbox',
      fbr_seller_ntncnic: record?.fbr_seller_ntncnic || '',
      fbr_seller_strn: record?.fbr_seller_strn || '',
      fbr_seller_business_name: record?.fbr_seller_business_name || '',
      fbr_seller_province: record?.fbr_seller_province || '',
      fbr_seller_address: record?.fbr_seller_address || '',
      fbr_pos_id: record?.fbr_pos_id || '',
      fbr_default_scenario_id: record?.fbr_default_scenario_id || '',
      fbr_passed_scenarios: Array.isArray(record?.fbr_passed_scenarios) ? record.fbr_passed_scenarios : [],
      fbr_token_sandbox_configured: !!record?.fbr_token_sandbox,
      fbr_token_production_configured: !!record?.fbr_token_production,
      pra_enabled: !!record?.pra_enabled,
      pra_mode: record?.pra_mode || 'sandbox',
      pra_pos_id: record?.pra_pos_id || '',
      pra_pntn: record?.pra_pntn || '',
      pra_business_name: record?.pra_business_name || '',
      pra_address: record?.pra_address || '',
      pra_access_token_configured: !!record?.pra_access_token,
      srb_enabled: !!record?.srb_enabled,
      srb_mode: record?.srb_mode || 'sandbox',
      srb_pos_id: record?.srb_pos_id ?? '',
      srb_ntn: record?.srb_ntn || '',
      srb_business_name: record?.srb_business_name || '',
      srb_rate_override: record?.srb_rate_override || 'digital_8',
      srb_pos_user_configured: !!record?.srb_pos_user,
      srb_pos_pass_configured: !!record?.srb_pos_pass,
      kpra_enabled: !!record?.kpra_enabled,
      kpra_ntn: record?.kpra_ntn || '',
      kpra_pos_id: record?.kpra_pos_id || '',
      kpra_key_configured: !!record?.kpra_key,
      bra_enabled: !!record?.bra_enabled,
      bra_mode: record?.bra_mode || 'sandbox',
      bra_pos_id: record?.bra_pos_id || '',
      bra_ntn: record?.bra_ntn || '',
      bra_business_name: record?.bra_business_name || '',
      bra_address: record?.bra_address || '',
      bra_access_token_configured: !!record?.bra_access_token,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}