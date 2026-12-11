import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { probePraConnection } from '../../shared/praReporting.ts';

// PRA (PUNJAB e-IMS) CONNECTION TEST — answers the vendor's question: does PRA
// accept my SAVED credentials, and which IP do my sales come from (the IP PRA has
// to whitelist)?
//
// It calls PRA's own VALIDATE endpoint with a minimal test invoice — the same
// call the driver makes before posting — so PRA's verdict is real. The validate
// endpoint never issues an invoice, so nothing is reported and no USIN is used
// up. The access token lives in the restricted VendorPaymentCredentials entity
// and never leaves this function; only its last 4 characters come back so the
// vendor can tell which token was tested.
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
      : (creds?.pra_mode === 'production' ? 'production' : 'sandbox');

    // Best effort: the IP PRA must whitelist. Never fatal — a failure here must
    // not hide the actual PRA result.
    // IPv4 first — PRA whitelists IPv4 addresses, so an IPv6 answer is not useful
    // on its own. Falls back to any address if the IPv4 echo is unavailable.
    let egressIp: string | null = null;
    try {
      const v4 = await fetch('https://ipv4.icanhazip.com', { signal: AbortSignal.timeout(5000) });
      if (v4.ok) egressIp = String(await v4.text()).trim() || null;
    } catch (_) {
      egressIp = null;
    }
    if (!egressIp) {
      try {
        const any = await fetch('https://api64.ipify.org?format=json', { signal: AbortSignal.timeout(5000) });
        if (any.ok) {
          const data: any = await any.json().catch(() => null);
          egressIp = String(data?.ip || '').trim() || null;
        }
      } catch (_) {
        egressIp = null;
      }
    }

    const probe = await probePraConnection(creds || {}, mode);

    // The whitelisting hint belongs with a token rejection: that is the one
    // answer a missing IP whitelist produces.
    const message = probe.reason === 'invalid_token' && egressIp
      ? `${probe.message} This app reports from ${egressIp}.`
      : probe.message;

    return Response.json({
      ok: probe.ok,
      mode: probe.mode,
      http_status: probe.http_status,
      egress_ip: egressIp,
      reason: probe.reason,
      errors: probe.errors || [],
      token_tail: probe.token_tail,
      token_verified: probe.ok,
      checked_at: new Date().toISOString(),
      message,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}