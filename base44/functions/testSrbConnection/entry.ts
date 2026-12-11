import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { probeSrbConnection } from '../../shared/srbReporting.ts';

// SRB (SINDH REVENUE BOARD) CONNECTION TEST — answers the vendor's question:
// does SRB accept the credentials I saved?
//
// SRB has no separate validate call, so the probe posts a small invoice with
// transType "Test" and a fixed CONNTEST invoice id: SRB's own answer proves the
// POS id, NTN and POS username/password, and a Test invoice is not counted as a
// sale. The username and password live in the restricted
// VendorPaymentCredentials entity and never leave this function — the response
// carries only the outcome.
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
      : (creds?.srb_mode === 'production' ? 'production' : 'sandbox');

    const probe = await probeSrbConnection({ ...(creds || {}), srb_mode: mode });

    return Response.json({
      ok: probe.ok,
      mode: probe.mode,
      http_status: probe.http_status,
      pos_id: probe.pos_id,
      reason: probe.reason,
      errors: probe.errors || [],
      token_verified: probe.ok,
      checked_at: new Date().toISOString(),
      message: probe.message,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}