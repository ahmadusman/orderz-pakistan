import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { probeBraConnection } from '../../shared/braReporting.ts';

// BRA (BALOCHISTAN REVENUE AUTHORITY) CONNECTION TEST — answers the vendor's
// question: does BRA accept my SAVED credentials?
//
// It calls BRA's own VALIDATE endpoint with a minimal test invoice — the same
// call the driver makes before posting — so BRA's verdict is real. The validate
// endpoint never issues an invoice, so nothing is reported. The access token
// lives in the restricted VendorPaymentCredentials entity and never leaves this
// function; only its last 4 characters come back so the vendor can tell which
// token was tested.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const targetId = (user.role === 'admin' && body?.target_vendor_id) ? body.target_vendor_id : user.id;

    const creds = (await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: targetId }))[0];
    const mode = body?.mode === 'production' || body?.mode === 'sandbox'
      ? body.mode
      : (creds?.bra_mode === 'production' ? 'production' : 'sandbox');

    const probe = await probeBraConnection(creds || {}, mode);

    return Response.json({
      ok: probe.ok,
      mode: probe.mode,
      http_status: probe.http_status,
      reason: probe.reason,
      errors: probe.errors || [],
      token_tail: probe.token_tail,
      token_verified: probe.ok,
      checked_at: new Date().toISOString(),
      message: probe.message,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}