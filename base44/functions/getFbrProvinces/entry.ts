import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// FBR province reference list for the Digital Invoicing seller details.
//
// Reads the vendor's own FBR bearer token (chosen by mode) from the restricted
// VendorPaymentCredentials entity and asks FBR's reference API for the list, so
// the dropdown always offers exactly what FBR accepts. The token never leaves
// this function. If FBR's endpoint is unreachable, slow or answers in an
// unexpected shape, the standard FBR province list is returned instead — the
// settings screen must stay usable while FBR is down.

const FBR_BASE = 'https://gw.fbr.gov.pk/pdi/v1';

const FALLBACK_PROVINCES = [
  { code: '1', name: 'Punjab' },
  { code: '2', name: 'Sindh' },
  { code: '3', name: 'Khyber Pakhtunkhwa' },
  { code: '4', name: 'Balochistan' },
  { code: '5', name: 'Islamabad Capital Territory' },
  { code: '6', name: 'Gilgit-Baltistan' },
  { code: '7', name: 'Azad Jammu & Kashmir' },
];

function normalizeProvinces(payload: any) {
  const raw = Array.isArray(payload) ? payload
    : Array.isArray(payload?.data) ? payload.data
      : Array.isArray(payload?.provinces) ? payload.provinces
        : Array.isArray(payload?.data?.provinces) ? payload.data.provinces
          : [];
  return raw.map((p: any) => ({
    code: String(p?.code ?? p?.provinceCode ?? p?.id ?? p?.value ?? '').trim(),
    name: String(p?.description ?? p?.name ?? p?.provinceName ?? p?.label ?? p?.province ?? '').trim(),
  })).filter((p: any) => p.code && p.name);
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const targetId = (user.role === 'admin' && body?.target_vendor_id) ? body.target_vendor_id : user.id;

    const creds = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: targetId });
    const c: any = creds[0] || {};
    const mode = body?.mode === 'production' || (!body?.mode && c.fbr_mode === 'production') ? 'production' : 'sandbox';
    const token = mode === 'production' ? c.fbr_token_production : c.fbr_token_sandbox;

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    for (const path of ['/provinces', '/ref/provinces']) {
      try {
        const res = await fetch(`${FBR_BASE}${path}`, { headers, signal: AbortSignal.timeout(8000) });
        if (!res.ok) continue;
        const list = normalizeProvinces(await res.json());
        if (list.length) return Response.json({ provinces: list, source: 'fbr' });
      } catch (_) {
        // try the next reference path, then fall back
      }
    }

    return Response.json({ provinces: FALLBACK_PROVINCES, source: 'fallback' });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}