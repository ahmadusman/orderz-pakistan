import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// PRA (PUNJAB e-IMS) CONNECTION TEST — answers the vendor's question: is PRA's
// e-IMS gateway reachable from this app, does it accept my SAVED token, and which
// IP do my sales come from (the IP PRA has to whitelist)?
//
// Read-only: it never posts a bill and never creates anything at PRA. The access
// token lives in the restricted VendorPaymentCredentials entity and never leaves
// this function — only its last 4 characters are echoed back so the vendor can
// tell which token was tested.
//
// PRA publishes no separate "check my token" endpoint, so this probes the e-IMS
// gateway itself. A 401/403 is a definite rejection (bad token, or the reporting
// IP is not whitelisted); any other answer proves reachability, and only a real
// invoice post proves the token end to end.
const PRA_GATEWAY = 'https://eims.pra.punjab.gov.pk';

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
    const token = creds?.pra_access_token;

    // Best effort: the IP PRA must whitelist. Never fatal — a failure here must
    // not hide the actual gateway result.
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

    if (!token) {
      return Response.json({
        ok: false,
        mode,
        egress_ip: egressIp,
        reason: 'missing_token',
        message: 'No PRA access token saved yet — enter one and save, then test again.',
      });
    }

    let res: Response;
    try {
      res = await fetch(PRA_GATEWAY, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
    } catch (err: any) {
      console.error('[PRA test] unreachable:', err?.message || err);
      return Response.json({
        ok: false,
        mode,
        egress_ip: egressIp,
        reason: 'unreachable',
        message: `Could not reach PRA's e-IMS gateway (eims.pra.punjab.gov.pk). Check the connection and try again.`,
      });
    }

    if (res.status === 401 || res.status === 403) {
      return Response.json({
        ok: false,
        mode,
        http_status: res.status,
        egress_ip: egressIp,
        reason: 'invalid_token',
        message: `PRA rejected the request (HTTP ${res.status}). The token may be wrong or expired, or this IP (${egressIp || 'unknown'}) is not whitelisted by PRA.`,
      });
    }

    if (res.status >= 500) {
      return Response.json({
        ok: false,
        mode,
        http_status: res.status,
        egress_ip: egressIp,
        reason: 'gateway_error',
        message: `PRA answered HTTP ${res.status}. The gateway is having trouble — try again shortly.`,
      });
    }

    return Response.json({
      ok: true,
      mode,
      http_status: res.status,
      egress_ip: egressIp,
      token_tail: String(token).slice(-4),
      token_verified: false,
      checked_at: new Date().toISOString(),
      message: `PRA's e-IMS gateway is reachable and did not reject the ${mode} token. Only a real invoice post proves the token fully.`,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}