// SRB (Sindh Revenue Board cloud POS) — the Sindh driver for the tax-authority
// model.
//
// Mirrors base44/shared/praReporting.ts: same result shape, the same
// never-report-twice guard and the same rule that a reporting failure NEVER
// blocks the sale (the kitchen keeps working; the outcome is stored on the
// order). What differs is the authority: SRB's single SalesInvoiceService call,
// its flat invoice payload and its "Test" / "Live" transType switch.
//
// Endpoint and field names follow SRB's "POS API — Cloud Based Integration
// Guide" (v1.0). Sandbox and production share one URL; transType decides which
// side of SRB's service the invoice lands on.
//
// Server-only: reads the secret POS username and password from the restricted
// VendorPaymentCredentials entity. Never import this from frontend code.
//
// Every request and response is logged with the credentials MASKED — the raw
// username and password must never reach a log line, an order record or a
// response body.

export type SrbResult = {
  status: 'reported' | 'failed' | 'queued' | 'not_sent';
  skipped?: boolean;
  reason?: string;
  invoice_number?: string;
  qr_payload?: string;
  provisional_ref?: string;
  http_status?: number;
  stage?: 'post';
  errors?: string[];
  response?: any;
};

// SRB's cloud POS invoice service. Both environments post here; `transType`
// ("Test" / "Live") selects the environment. If SRB issues a separate host,
// correcting it here is the only edit needed.
export const SRB_ENDPOINTS = {
  sandbox: 'https://pos.srb.gos.pk/ePOSGateway/v1/SalesInvoiceService.api',
  production: 'https://pos.srb.gos.pk/ePOSGateway/v1/SalesInvoiceService.api',
} as const;

const money = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const maskValue = (v?: string) => (v ? `••••${v.slice(-2)}` : '(none)');

// SRB wants a local wall-clock stamp in "yyyy-MM-dd HH:mm:ss" (Asia/Karachi),
// not the server's UTC clock.
function pkDateTime(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

function pkDay(d: Date): string {
  return pkDateTime(d).slice(0, 10).replace(/-/g, '');
}

// SRB's modeOfPay vocabulary: Cash or Card (a wallet / Raast / bank payment is
// a card-side digital payment).
const CASH_METHODS = new Set(['cash', 'cod', 'cash_on_delivery', 'counter_cash', 'cash_delivery']);
function modeOfPay(paymentMethod?: string | null): 'Cash' | 'Card' {
  return CASH_METHODS.has(String(paymentMethod || '').trim().toLowerCase()) ? 'Cash' : 'Card';
}

function pickInvoiceNumber(data: any): string {
  return String(data?.srbInvoiceId ?? data?.SRBInvoiceId ?? data?.srbInvoiceID ?? '').trim();
}

// SRB echoes the submitted POS username and password back in its error text
// ("Invalid POS User / Password(user/pass) provided"). That answer is stored on
// the order and shown in the admin view, so the credentials are redacted before
// anything is written, logged or returned.
function redactText(text: string, secrets: string[]): string {
  let out = text;
  for (const s of secrets) {
    if (s && s.length >= 3) out = out.split(s).join('••••');
  }
  return out;
}

function redactDeep(value: any, secrets: string[]): any {
  if (typeof value === 'string') return redactText(value, secrets);
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, secrets));
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactDeep(v, secrets);
    return out;
  }
  return value;
}

// What SRB objected to, in words the vendor can act on. SRB answers with
// status / resCode / error, plus lists of missing required parameters.
// `secrets` (the POS username and password) are redacted out of every message.
export function srbErrors(data: any, httpStatus: number, secrets: string[] = []): string[] {
  const out: string[] = [];
  const push = (v: any) => {
    const s = redactText(String(v ?? '').trim(), secrets);
    if (s && !out.includes(s)) out.push(s);
  };
  if (data && typeof data === 'object') {
    push(data.error);
    push(data.message);
    if (Array.isArray(data.errors)) {
      for (const e of data.errors) {
        if (typeof e === 'string') push(e);
        else push(e?.error || e?.message || '');
      }
    }
    const required = data['Required Parameter(s) Missing'];
    if (required) push(`Missing: ${Array.isArray(required) ? required.join(', ') : required}`);
    const code = String(data.resCode ?? '').trim();
    const status = String(data.status ?? '').trim();
    if (code && code !== '00') push(`SRB resCode ${code}${status ? ` (${status})` : ''}`);
  }
  if (!out.length && httpStatus >= 400) push(`SRB answered HTTP ${httpStatus}`);
  return out;
}

// A local reference the receipt can carry until SRB answers.
async function buildProvisionalRef(base44: any, order: any, creds: any): Promise<string> {
  const now = new Date();
  const day = pkDay(now);
  const startOfDay = new Date(`${pkDateTime(now).slice(0, 10)}T00:00:00+05:00`).toISOString();
  let counter = 1;
  try {
    counter = (await base44.asServiceRole.entities.Order.count({
      vendor_id: order.vendor_id,
      created_date: { $gte: startOfDay },
    })) || 1;
  } catch (_) {
    counter = 1;
  }
  return `SRB-${creds.srb_ntn || 'NTN'}-${creds.srb_pos_id || 'POS'}-${day}-${String(counter).padStart(6, '0')}`;
}

// SRB's rate for a sale: the reduced 8% applies to digital payments at an
// SRB-integrated outlet, cash pays the standard 15%. A vendor SRB has given
// written permission to charge 15% on digital sets srb_rate_override =
// "standard_15", which forces 15% for every method. Mirrors resolveTaxRate in
// base44/shared/taxAuthority.ts (kept local so the two modules never import each
// other in a cycle).
// The PoS service fee SRB raises on each invoice, as it appears on the invoice.
export const SRB_POS_SERVICE_FEE_LINE = 'Rs. 1 SRB PoS service fee';

export function srbRate(paymentMethod?: string | null, creds?: any): number {
  if (String(creds?.srb_rate_override || '').trim() === 'standard_15') return 15;
  return CASH_METHODS.has(String(paymentMethod || '').trim().toLowerCase()) ? 15 : 8;
}

// The invoice body SRB's service expects. Every field is always present, every
// amount is a non-negative plain number (no currency symbols), and the totals
// follow SRB's own arithmetic, which it validates:
//   taxAmount = (saleValue + serviceCharges + extraCharges) x rateValue/100
//   netAmount = saleValue + serviceCharges + extraCharges + taxAmount - discountAmount
// The taxable base is the subtotal after the discount; rateValue is SRB's rate
// for this payment method (see srbRate). Non-taxable extras (delivery,
// packaging, tip) are named in extraInf instead of being folded into a taxed
// field. `items` carries the same sale line by line for the vendor's records.
export function buildSrbPayload(order: any, creds: any, profile: any, opts?: { transType?: 'Test' | 'Live'; invoiceId?: string }) {
  const voided = new Set((order.voided_lines || []).map((v: any) => v.line_id));
  const lines = (order.items || []).filter((line: any) => !voided.has(line.line_id));

  const subtotal = money(order.subtotal ?? lines.reduce(
    (sum: number, line: any) => sum + (Number(line.subtotal ?? (Number(line.price) || 0) * (Number(line.quantity) || 0)) || 0),
    0,
  ));
  const discount = money(order.discount_amount);
  const base = Math.max(0, money(subtotal - discount));
  const rate = srbRate(order.payment_method, creds);
  const taxAmount = Math.max(0, money(base * (rate / 100)));
  const netAmount = Math.max(0, money(base + taxAmount));

  const items = lines.map((line: any) => {
    const quantity = Math.max(0, Number(line.quantity) || 0);
    const value = Math.max(0, money(Number(line.subtotal ?? (Number(line.price) || 0) * quantity)));
    const lineTax = Math.max(0, money(value * (rate / 100)));
    return {
      description: [line.name, line.variation].filter(Boolean).join(' — ').slice(0, 200) || 'Item',
      quantity,
      value,
      taxAmount: lineTax,
      total: Math.max(0, money(value + lineTax)),
    };
  });

  const extras = [
    // SRB bills a Rs. 1 PoS service fee on every invoice. It is SRB's own charge
    // to the outlet — not money collected from the customer — so it is named on
    // the invoice and never added to saleValue, taxAmount or netAmount.
    SRB_POS_SERVICE_FEE_LINE,
    Number(order.delivery_fee) ? `Delivery ${money(order.delivery_fee)}` : '',
    Number(order.packaging_fee) ? `Packaging ${money(order.packaging_fee)}` : '',
    Number(order.other_fees) ? `Other ${money(order.other_fees)}` : '',
    Number(order.tip_amount) ? `Tip ${money(order.tip_amount)}` : '',
    discount ? `Discount ${discount}` : '',
  ].filter(Boolean).join('; ');

  const payload: Record<string, any> = {
    posId: Number(creds?.srb_pos_id) || 0,
    name: String(creds?.srb_business_name || profile?.vendor_store_name || '').trim(),
    ntn: String(creds?.srb_ntn || '').trim(),
    invoiceDateTime: pkDateTime(new Date(order.created_date || Date.now())),
    invoiceType: 1,
    invoiceId: String(opts?.invoiceId || order.order_number || order.id),
    rateValue: rate,
    saleValue: base,
    taxAmount,
    discountAmount: 0,
    serviceCharges: 0,
    extraCharges: 0,
    netAmount,
    consumerName: order.customer_name || 'N/A',
    consumerMobile: order.customer_phone || 'N/A',
    consumerEmail: 'N/A',
    consumerNTN: order.customer_cnic || order.customer_ntn || 'N/A',
    address: order.customer_address || 'N/A',
    cpcCode: 'N/A',
    extraInf: extras || 'N/A',
    modeOfPay: modeOfPay(order.payment_method),
    // SRB serves sandbox and production from the same URL: transType is what
    // decides which side the invoice lands on ("Test" / "Live").
    transType: opts?.transType || (creds?.srb_mode === 'production' ? 'Live' : 'Test'),
    posUser: String(creds?.srb_pos_user || ''),
    posPass: String(creds?.srb_pos_pass || ''),
    items,
  };
  return { payload, base, taxAmount, netAmount, rate, lineCount: lines.length };
}

// Reports one sale to SRB and writes the outcome into the order's generic
// tax_* fields (SRB has no fbr_* counterpart: the tax_* fields ARE its record).
//
// Idempotent: an order already carrying an SRB fiscal number is never sent
// again — that is what keeps a retry from invoicing the same sale twice.
export async function reportOrderToSrb(base44: any, order: any): Promise<SrbResult> {
  if (order?.tax_invoice_number && order?.tax_authority_used === 'srb') {
    if (order.tax_status !== 'reported') {
      await base44.asServiceRole.entities.Order.update(order.id, { tax_status: 'reported' });
    }
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number };
  }
  if (order?.tax_status === 'reported' && order?.tax_authority_used === 'srb') {
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number || '' };
  }
  if (order?.tax_response?.authority === 'srb' && order?.tax_response?.status === 'reported') {
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number || '' };
  }

  const creds = (await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: order.vendor_id }))[0];
  if (!creds?.srb_enabled) {
    return { status: 'not_sent', skipped: true, reason: 'srb_disabled' };
  }
  if (!creds?.srb_pos_id || !creds?.srb_pos_user || !creds?.srb_pos_pass || !creds?.srb_ntn) {
    return { status: 'not_sent', skipped: true, reason: 'missing_credentials' };
  }

  const mode = creds.srb_mode === 'production' ? 'production' : 'sandbox';
  const profile = (await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id }))[0] || {};
  const { payload, netAmount, lineCount } = buildSrbPayload(order, creds, profile);

  if (!lineCount) {
    return { status: 'not_sent', skipped: true, reason: 'no_items' };
  }

  const endpoint = SRB_ENDPOINTS[mode];
  const secrets = [String(creds.srb_pos_pass || ''), String(creds.srb_pos_user || '')].filter(Boolean);
  console.log(`[SRB] post ${mode} (posUser ${maskValue(creds.srb_pos_user)}, posId ${payload.posId}) invoice ${payload.invoiceId}`);
  // The request as it goes out, with the POS password masked.
  console.log('[SRB] request', redactText(JSON.stringify({ ...payload, posPass: '••••', items: `[${payload.items.length} lines]` }), secrets));

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    // Network failure / timeout: the sale stays printable with a local reference.
    const provisional = await buildProvisionalRef(base44, order, creds);
    console.error('[SRB] network failure:', err?.message || err);
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'srb',
      tax_status: 'queued',
      tax_response: {
        authority: 'srb',
        driver: 'reportInvoiceToSRB',
        status: 'queued',
        stage: 'post',
        error: String(err?.message || err),
        provisional_ref: provisional,
        mode,
        at: new Date().toISOString(),
      },
    });
    return { status: 'queued', stage: 'post', provisional_ref: provisional };
  }

  const raw = await res.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
  console.log(`[SRB] response ${res.status}:`, redactText(raw.slice(0, 1000), secrets));

  const invoiceNumber = pickInvoiceNumber(data);
  const resCode = String(data?.resCode ?? '').trim();
  const ok = res.ok && !!invoiceNumber && (!resCode || resCode === '00');

  if (ok) {
    // SRB returns the verification link its QR must encode. A self-describing
    // payload is only a fallback if the link is missing.
    const qr = String(data?.QRCodeLink || data?.qrCodeLink || data?.qrCode || '').trim()
      || `SRB|${payload.posId}|${payload.invoiceId}|${invoiceNumber}|${netAmount.toFixed(2)}|${payload.invoiceDateTime}`;
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'srb',
      tax_status: 'reported',
      tax_invoice_number: invoiceNumber,
      tax_qr_payload: qr,
      tax_response: {
        authority: 'srb',
        driver: 'reportInvoiceToSRB',
        status: 'reported',
        invoice_number: invoiceNumber,
        invoice_id: payload.invoiceId,
        pos_id: String(payload.posId),
        mode,
        response: redactDeep(data, secrets),
        at: new Date().toISOString(),
      },
    });
    return { status: 'reported', invoice_number: invoiceNumber, qr_payload: qr };
  }

  // SRB rejected the invoice: record it, never block the order. The stored answer
  // carries no credentials — SRB echoes them back in its error text.
  const errors = srbErrors(data, res.status, secrets);
  const safeResponse = redactDeep(data, secrets);
  await base44.asServiceRole.entities.Order.update(order.id, {
    tax_authority_used: 'srb',
    tax_status: 'failed',
    tax_response: {
      authority: 'srb',
      driver: 'reportInvoiceToSRB',
      status: 'failed',
      stage: 'post',
      http_status: res.status,
      errors,
      response: safeResponse,
      mode,
      at: new Date().toISOString(),
    },
  });
  return { status: 'failed', stage: 'post', http_status: res.status, errors, response: safeResponse };
}

// ── CONNECTION TEST ─────────────────────────────────────────────────────────
// Used by testSrbConnection (the settings card's "Validate / Test connection").
// SRB has no separate validate call, so the probe posts a small invoice with
// transType "Test" and a fixed CONNTEST invoice id: SRB answers with its own
// verdict on posId, NTN, posUser and posPass, and a Test invoice is not counted
// as a sale.
export type SrbProbeResult = {
  ok: boolean;
  mode: 'sandbox' | 'production';
  http_status?: number;
  reason?: 'missing_credentials' | 'unreachable' | 'invalid_credentials' | 'gateway_error' | 'rejected';
  message: string;
  errors?: string[];
  pos_id?: string;
};

export async function probeSrbConnection(creds: any): Promise<SrbProbeResult> {
  const posId = Number(creds?.srb_pos_id) || 0;
  const user = String(creds?.srb_pos_user || '');
  const pass = String(creds?.srb_pos_pass || '');
  const ntn = String(creds?.srb_ntn || '');
  const mode: 'sandbox' | 'production' = creds?.srb_mode === 'production' ? 'production' : 'sandbox';

  if (!posId || !user || !pass || !ntn) {
    return { ok: false, mode, reason: 'missing_credentials', message: 'SRB needs the POS ID, POS username, POS password and NTN — save all four, then test again.' };
  }

  const payload = {
    posId,
    name: String(creds?.srb_business_name || 'CONNECTION TEST').trim(),
    ntn,
    invoiceDateTime: pkDateTime(new Date()),
    invoiceType: 1,
    invoiceId: `CONNTEST-${Date.now()}`,
    rateValue: 8,
    saleValue: 100,
    taxAmount: 8,
    discountAmount: 0,
    serviceCharges: 0,
    extraCharges: 0,
    netAmount: 108,
    consumerName: 'Connection Test',
    consumerMobile: 'N/A',
    consumerEmail: 'N/A',
    consumerNTN: 'N/A',
    address: 'N/A',
    cpcCode: 'N/A',
    extraInf: 'Connection test',
    modeOfPay: 'Card',
    transType: 'Test',
    posUser: user,
    posPass: pass,
  };

  const endpoint = SRB_ENDPOINTS[mode];
  const secrets = [pass, user].filter(Boolean);
  console.log(`[SRB] connection test → ${mode} (posUser ${maskValue(user)}, posId ${posId})`);

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    console.error('[SRB] connection test unreachable:', err?.message || err);
    return { ok: false, mode, reason: 'unreachable', message: "Could not reach SRB's cloud POS service. Check the connection and try again.", pos_id: String(posId) };
  }

  const raw = await res.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
  console.log(`[SRB] connection test ${res.status}:`, redactText(raw.slice(0, 500), secrets));

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false, mode, http_status: res.status, reason: 'invalid_credentials', pos_id: String(posId),
      message: `SRB rejected the credentials (HTTP ${res.status}). Check the POS username and password issued on the SRB POS portal.`,
    };
  }
  if (res.status >= 500) {
    return {
      ok: false, mode, http_status: res.status, reason: 'gateway_error', pos_id: String(posId),
      message: `SRB answered HTTP ${res.status}. Its service is having trouble — try again shortly.`,
    };
  }

  const invoiceNumber = pickInvoiceNumber(data);
  const resCode = String(data?.resCode ?? '').trim();
  if (res.ok && invoiceNumber && (!resCode || resCode === '00')) {
    return {
      ok: true, mode, http_status: res.status, pos_id: String(posId),
      message: `SRB accepted the test invoice — the POS ID, NTN and POS username/password are valid. It was sent as a test, so no sale was recorded.`,
    };
  }

  const errors = srbErrors(data, res.status, secrets);
  const authFailure = errors.some((e) => /user|pass|credential|auth/i.test(e));
  return {
    ok: false, mode, http_status: res.status, pos_id: String(posId),
    reason: authFailure ? 'invalid_credentials' : 'rejected',
    errors,
    message: authFailure
      ? 'SRB rejected the POS username or password — check the credentials issued on the SRB POS portal.'
      : 'SRB reached the outlet but rejected the test invoice — fix the details it lists and test again.',
  };
}