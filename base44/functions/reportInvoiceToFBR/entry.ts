import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// FBR DIGITAL INVOICING — reports one sale to FBR and stores what FBR returns.
//
// Server-only: the bearer token lives in the restricted VendorPaymentCredentials
// entity and is never returned to any caller. Called automatically by the
// "FBR Invoice Reporting" workflow the moment an order becomes paid/delivered,
// and callable by the vendor's own server code for a retry.
//
// A reporting failure NEVER blocks the order: FBR's answer is stored on the order
// (fbr_status + fbr_response) and the sale keeps flowing through the kitchen.

const ENDPOINTS: Record<string, string> = {
  sandbox: 'https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata_sb',
  production: 'https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata',
};

// Sandbox only: FBR runs the very same payload through the same rules WITHOUT
// issuing an invoice, so the vendor learns exactly what FBR objects to before a
// real posting attempt.
const VALIDATE_ENDPOINT = 'https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata_sb';

// FBR's generic values for a walk-in, unregistered buyer.
const UNREGISTERED_NTN = '0000000000000';
const UNREGISTERED_TYPE = 'Unregistered';
// Fallback HS code — FBR rejects an unknown code, and the response is stored so
// the vendor can see it. A menu item's own hs_code is used when present.
const DEFAULT_HS_CODE = '0000.0000';

const money = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const maskToken = (t?: string) => (t ? `••••${t.slice(-4)}` : '(none)');

// Business date in Pakistan (FBR's own day), as YYYY-MM-DD.
function pkDate(d: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function pickInvoiceNumber(data: any): string {
  return String(
    data?.invoiceNumber ?? data?.IRN ?? data?.irn ?? data?.invoice_number
    ?? data?.validationResponse?.invoiceNumber ?? ''
  ).trim();
}

// What FBR objected to, in words the vendor can act on. FBR answers with
// statusCode/status/errorCode/error (and sometimes an errors[] array).
function fbrErrors(data: any, httpStatus: number): string[] {
  const out: string[] = [];
  const push = (v: any) => {
    const s = String(v ?? '').trim();
    if (s && !out.includes(s)) out.push(s);
  };
  if (data && typeof data === 'object') {
    push(data.error);
    push(data.errorCode);
    push(data.message);
    if (Array.isArray(data.errors)) {
      for (const e of data.errors) {
        if (typeof e === 'string') push(e);
        else push(e?.error || e?.message || e?.errorCode || '');
      }
    }
    const code = String(data.statusCode ?? '').trim();
    if (code && !['00', '0', '0000'].includes(code)) push(`FBR statusCode ${code}`);
  }
  if (!out.length && httpStatus >= 400) push(`FBR answered HTTP ${httpStatus}`);
  return out;
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.order_id || '').trim();
    if (!orderId) return Response.json({ error: 'order_id is required' }, { status: 400 });

    // Server-to-server callers (the workflow) arrive with no user; a signed-in
    // caller may only report their own vendor's order.
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    const order = await base44.asServiceRole.entities.Order.get(orderId)
      .catch((e: any) => (e?.status === 404 ? null : Promise.reject(e)));
    if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

    if (user && user.role !== 'admin' && user.id !== order.vendor_id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Already reported — never send the same sale twice.
    if (order.fbr_status === 'reported') {
      return Response.json({ status: 'reported', skipped: true, invoice_number: order.fbr_invoice_number || '' });
    }

    const creds = (await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: order.vendor_id }))[0];
    if (!creds?.fbr_enabled) {
      return Response.json({ status: 'not_sent', skipped: true, reason: 'fbr_disabled' });
    }

    const mode = creds.fbr_mode === 'production' ? 'production' : 'sandbox';
    const token = mode === 'production' ? creds.fbr_token_production : creds.fbr_token_sandbox;
    if (!token) {
      return Response.json({ status: 'not_sent', skipped: true, reason: 'missing_token' });
    }

    const profile = (await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id }))[0] || {};
    const taxRate = Number(profile?.vendor_tax?.percentage) || 0;
    const rateLabel = `${taxRate}%`;
    const province = creds.fbr_seller_province || '';

    // One FBR line per order line. Voided lines were pulled from the sale and are
    // excluded — they are not part of what the customer paid for.
    const voided = new Set((order.voided_lines || []).map((v: any) => v.line_id));
    const items = (order.items || [])
      .filter((line: any) => !voided.has(line.line_id))
      .map((line: any) => {
        const quantity = Number(line.quantity) || 0;
        const lineTotal = Number(line.subtotal ?? (Number(line.price) || 0) * quantity);
        const net = money(lineTotal);
        const tax = money(net * (taxRate / 100));
        return {
          hsCode: String(line.hs_code || line.hsCode || DEFAULT_HS_CODE),
          productDescription: [line.name, line.variation].filter(Boolean).join(' — ').slice(0, 200) || 'Item',
          rate: rateLabel,
          uoM: 'Numbers, pieces, units',
          quantity,
          valueSalesExcludingST: net,
          salesTaxApplicable: tax,
          totalValues: money(net + tax),
          saleType: 'Goods at standard rate (default)',
        };
      });

    if (!items.length) {
      return Response.json({ status: 'not_sent', skipped: true, reason: 'no_items' });
    }

    const invoiceDate = pkDate(new Date(order.created_date || Date.now()));
    const payload: Record<string, any> = {
      invoiceType: 'Sale Invoice',
      invoiceDate,
      sellerNTNCNIC: creds.fbr_seller_ntncnic || '',
      sellerBusinessName: creds.fbr_seller_business_name || profile.vendor_store_name || '',
      sellerProvince: province,
      sellerAddress: creds.fbr_seller_address || '',
      buyerNTNCNIC: UNREGISTERED_NTN,
      buyerBusinessName: order.customer_name || 'Walk-in Customer',
      buyerProvince: province,
      buyerRegistrationType: UNREGISTERED_TYPE,
      invoiceRefNo: order.id,
      items,
    };
    // FBR only accepts a scenario id in the sandbox environment.
    if (mode === 'sandbox' && creds.fbr_default_scenario_id) {
      payload.scenarioId = creds.fbr_default_scenario_id;
    }

    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' };

    // Sandbox: validate first so FBR's own validation errors reach the vendor
    // instead of a bare failed posting.
    if (mode === 'sandbox') {
      let vres: Response | null = null;
      try {
        vres = await fetch(VALIDATE_ENDPOINT, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(20000),
        });
      } catch (err: any) {
        const provisional = await buildProvisionalRef(base44, order, creds);
        console.error('[FBR] validation network failure:', err?.message || err);
        await base44.asServiceRole.entities.Order.update(order.id, {
          fbr_status: 'queued',
          fbr_provisional_ref: provisional,
          fbr_response: { stage: 'validation', error: String(err?.message || err), mode, at: new Date().toISOString() },
        });
        return Response.json({ status: 'queued', stage: 'validation', provisional_ref: provisional });
      }

      const vraw = await vres.text();
      let vdata: any = null;
      try { vdata = vraw ? JSON.parse(vraw) : null; } catch { vdata = { raw: vraw }; }
      console.log(`[FBR] validate ${vres.status}:`, vraw.slice(0, 1000));

      const errors = fbrErrors(vdata, vres.status);
      if (errors.length) {
        await base44.asServiceRole.entities.Order.update(order.id, {
          fbr_status: 'failed',
          fbr_response: { stage: 'validation', http_status: vres.status, errors, response: vdata, mode, at: new Date().toISOString() },
        });
        return Response.json({ status: 'failed', stage: 'validation', http_status: vres.status, errors, response: vdata });
      }
    }

    const endpoint = ENDPOINTS[mode];
    console.log(`[FBR] reporting order ${order.id} → ${mode} (token ${maskToken(token)}, ${items.length} line(s), total ${order.total_amount})`);

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
      });
    } catch (err: any) {
      // Network failure / timeout: keep the sale printable with a local reference.
      const provisional = await buildProvisionalRef(base44, order, creds);
      console.error('[FBR] network failure:', err?.message || err);
      await base44.asServiceRole.entities.Order.update(order.id, {
        fbr_status: 'queued',
        fbr_provisional_ref: provisional,
        fbr_response: { error: String(err?.message || err), mode, at: new Date().toISOString() },
      });
      return Response.json({ status: 'queued', provisional_ref: provisional });
    }

    const raw = await res.text();
    let data: any = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
    console.log(`[FBR] response ${res.status}:`, raw.slice(0, 1000));

    const invoiceNumber = pickInvoiceNumber(data);
    const ok = res.ok && !!invoiceNumber;

    if (ok) {
      const qr = String(data?.qrCode || data?.qr_code || data?.QRCode || '').trim()
        || `https://e.fbr.gov.pk/esbn/Verification?InvoiceNumber=${encodeURIComponent(invoiceNumber)}`;
      await base44.asServiceRole.entities.Order.update(order.id, {
        fbr_status: 'reported',
        fbr_invoice_number: invoiceNumber,
        fbr_qr_payload: qr,
        fbr_reported_at: new Date().toISOString(),
        fbr_response: data,
        fbr_provisional_ref: '',
      });
      return Response.json({ status: 'reported', invoice_number: invoiceNumber, qr_payload: qr });
    }

    // FBR rejected the invoice (validation error): record it, never block the order.
    await base44.asServiceRole.entities.Order.update(order.id, {
      fbr_status: 'failed',
      fbr_response: data,
    });
    return Response.json({ status: 'failed', http_status: res.status, response: data });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}

// NTN + POS id + business date + a counter for that day — enough for the
// receipt to carry a local reference until FBR answers.
async function buildProvisionalRef(base44: any, order: any, creds: any) {
  const now = new Date();
  const day = pkDate(now).replace(/-/g, '');
  const startOfDay = new Date(`${pkDate(now)}T00:00:00+05:00`).toISOString();
  let counter = 1;
  try {
    counter = (await base44.asServiceRole.entities.Order.count({
      vendor_id: order.vendor_id,
      created_date: { $gte: startOfDay },
    })) || 1;
  } catch (_) {
    counter = 1;
  }
  return `${creds.fbr_seller_ntncnic || 'NTN'}-${creds.fbr_pos_id || 'POS'}-${day}-${String(counter).padStart(6, '0')}`;
}