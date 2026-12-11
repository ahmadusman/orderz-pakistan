import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// FBR CONNECTION TEST — answers one question for the vendor settings screen:
// does FBR accept my SAVED token for this mode, and is the gateway reachable?
//
// Read-only: it never posts an invoice and never creates anything at FBR. The
// token lives in the restricted VendorPaymentCredentials entity and never leaves
// this function — only its last 4 characters are echoed back so the vendor can
// tell which token was tested.
//
// FBR's reference API is the cheapest authenticated call available, so a 200
// there proves both reachability and that the token is accepted.

const REFERENCE_URLS = [
  'https://gw.fbr.gov.pk/pdi/v1/provinces',
  'https://gw.fbr.gov.pk/pdi/v1/ref/provinces',
];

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
      : (creds?.fbr_mode === 'production' ? 'production' : 'sandbox');
    const token = mode === 'production' ? creds?.fbr_token_production : creds?.fbr_token_sandbox;

    if (!token) {
      return Response.json({
        ok: false,
        mode,
        reason: 'missing_token',
        message: `No ${mode} token saved yet — enter one and save, then test again.`,
      });
    }

    let lastStatus = 0;
    for (const url of REFERENCE_URLS) {
      let res: Response;
      try {
        res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
      } catch (err: any) {
        console.error('[FBR test] unreachable:', err?.message || err);
        return Response.json({
          ok: false,
          mode,
          reason: 'unreachable',
          message: 'Could not reach FBR (gw.fbr.gov.pk). Check the internet connection and try again.',
        });
      }

      lastStatus = res.status;
      if (res.status === 401 || res.status === 403) {
        return Response.json({
          ok: false,
          mode,
          http_status: res.status,
          reason: 'invalid_token',
          message: `FBR rejected the ${mode} token (HTTP ${res.status}). It may be expired, mistyped, or issued for the other environment — issue a fresh one in IRIS.`,
        });
      }
      if (res.ok) {
        return Response.json({
          ok: true,
          mode,
          http_status: res.status,
          token_tail: String(token).slice(-4),
          checked_at: new Date().toISOString(),
          message: `FBR accepted the ${mode} token.`,
        });
      }
      // Any other status: try the next reference path before reporting.
    }

    return Response.json({
      ok: false,
      mode,
      http_status: lastStatus,
      reason: 'gateway_error',
      message: `FBR answered HTTP ${lastStatus}. The token was not rejected, but the gateway did not respond normally — try again shortly.`,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}