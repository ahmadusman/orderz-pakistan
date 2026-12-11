// KPRA (Khyber Pakhtunkhwa Revenue Authority) — the KP driver for the
// tax-authority model.
//
// KPRA documents TWO routes for restaurants: the RIMS Windows utility that runs
// on the restaurant PC (http://localhost:3000/api/invoice) and the LIVE cloud
// API. This driver uses the LIVE cloud API only — nothing here depends on
// software installed at the store, so it works from the cloud like every other
// driver in this folder.
//
// Contract (KPRA RIMS technical guide, posregistration.kpra.gov.pk/docs):
//   POST https://kpra.gov.pk/api/rims-integration          (JSON)
//   ntn (optional), pos_id, key, invoice_no,
//   amount (tax exclusive), tax_rate, tax_amount,
//   total_amount (tax inclusive), date_time "YYYY-MM-DD HH:MM:SS",
//   payment_mode (1 = cash, 2 = card; anything else defaults to 1)
//   Success is HTTP 201 with a transaction_id; the invoice QR is built from
//   pos_id + invoice_no.
//
// KPRA publishes NO sandbox endpoint: the same URL serves whatever credentials
// KPRA issued, so a "test" invoice is a real invoice. The connection test
// therefore probes with an intentionally incomplete body (see
// probeKpraConnection) instead of recording a sale.
//
// Server-only: the key is confidential and lives in the restricted
// VendorPaymentCredentials entity. Every request and response is logged with the
// key MASKED.

export type KpraResult = {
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

// KPRA's live RIMS endpoint. There is no separate sandbox host.
export const KPRA_ENDPOINT = 'https://kpra.gov.pk/api/rims-integration';

// KPRA's rates for a RIMS-integrated restaurant: the reduced 5% applies to
// digital payments (card, wallet, QR, Raast, PayFast), cash pays the standard
// 15%. One edit here moves checkout, the invoice and the settings preview
// together — mirrors TAX_AUTHORITIES.kpra in base44/shared/taxAuthority.ts.
export const KPRA_DIGITAL_RATE = 5;
export const KPRA_CASH_RATE = 15;

const money = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const maskValue = (v?: string) => (v ? `••••${v.slice(-2)}` : '(none)');

const CASH_METHODS = new Set(['cash', 'cod', 'cash_on_delivery', 'counter_cash', 'cash_delivery']);

export function isKpraCash(paymentMethod?: string | null): boolean {
  return CASH_METHODS.has(String(paymentMethod || '').trim().toLowerCase());
}

export function kpraRate(paymentMethod?: string | null): number {
  return isKpraCash(paymentMethod) ? KPRA_CASH_RATE : KPRA_DIGITAL_RATE;
}

// KPRA's payment_mode: 1 = cash, 2 = card. Digital wallets, QR and Raast are
// card-style (non-cash) payments for KPRA's purposes.
function paymentMode(paymentMethod?: string | null): 1 | 2 {
  return isKpraCash(paymentMethod) ? 1 : 2;
}

// KPRA reads date_time as Pakistan local time, "YYYY-MM-DD HH:MM:SS" with no
// timezone suffix.
function pkDateTime(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
}

function redactText(text: string, secrets: string[]): string {
  let out = String(text || '');
  for (const s of secrets) if (s && s.length > 2) out = out.split(s).join('••••');
  return out;
}

function redactDeep(value: any, secrets: string[]): any {
  if (value == null) return value;
  if (typeof value === 'string') return redactText(value, secrets);
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, secrets));
  if (typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactDeep(v, secrets);
    return out;
  }
  return value;
}

// The invoice body KPRA expects. `amount` is the tax-EXCLUSIVE value (subtotal
// after the discount), `tax_amount` the sales tax at KPRA's rate for this
// payment method, and `total_amount` the tax-inclusive total. Voided lines are
// excluded, exactly as they are on the receipt.
export function buildKpraPayload(order: any, creds: any, opts?: { invoiceNo?: string }) {
  const voided = new Set((order.voided_lines || []).map((v: any) => v.line_id));
  const lines = (order.items || []).filter((line: any) => !voided.has(line.line_id));

  const subtotal = money(order.subtotal ?? lines.reduce(
    (sum: number, line: any) => sum + (Number(line.subtotal ?? (Number(line.price) || 0) * (Number(line.quantity) || 0)) || 0),
    0,
  ));
  const discount = money(order.discount_amount);
  const amount = Math.max(0, money(subtotal - discount));
  const rate = kpraRate(order.payment_method);
  const taxAmount = Math.max(0, money(amount * (rate / 100)));
  const totalAmount = Math.max(0, money(amount + taxAmount));

  const ntn = String(creds?.kpra_ntn || '').trim();
  const payload: Record<string, any> = {
    // ntn is optional on KPRA's API: sent so KPRA logs it, never used to
    // authenticate.
    ...(ntn ? { ntn } : {}),
    pos_id: String(creds?.kpra_pos_id || '').trim(),
    key: String(creds?.kpra_key || ''),
    invoice_no: String(opts?.invoiceNo || order.order_number || order.id),
    amount,
    tax_rate: rate,
    tax_amount: taxAmount,
    total_amount: totalAmount,
    date_time: pkDateTime(new Date(order.created_date || Date.now())),
    payment_mode: paymentMode(order.payment_method),
  };
  return { payload, amount, taxAmount, totalAmount, rate, lineCount: lines.length };
}

// The local reference a sale carries while KPRA has not confirmed it — unique
// per POS per day, and obviously not a KPRA number.
async function buildProvisionalRef(base44: any, order: any, creds: any): Promise<string> {
  const now = new Date();
  const day = pkDateTime(now).slice(0, 10).replace(/-/g, '');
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
  return `KPRA-${String(creds?.kpra_pos_id || 'POS')}-${day}-${String(counter).padStart(6, '0')}`;
}

// KPRA's own complaint, with the key masked out of any echo.
export function kpraErrors(data: any, httpStatus: number, secrets: string[] = []): string[] {
  const out: string[] = [];
  const push = (v: any) => {
    const s = String(v == null ? '' : v).trim();
    if (s) out.push(redactText(s, secrets));
  };
  if (data && typeof data === 'object') {
    if (Array.isArray(data.errors)) data.errors.forEach((e: any) => push(typeof e === 'string' ? e : e?.message || JSON.stringify(e)));
    push(data.error);
    push(data.message);
    push(data.msg);
    if (!out.length && data.status && Number(httpStatus) >= 400) push(data.status);
  } else if (typeof data === 'string') {
    push(data);
  }
  if (!out.length) out.push(`KPRA answered HTTP ${httpStatus}`);
  return out;
}

// Reports one sale to KPRA's live API and writes the outcome into the order's
// generic tax_* fields (KPRA has no fbr_* counterpart: the tax_* fields ARE its
// record).
//
// Idempotent: an order already carrying a KPRA fiscal number is never sent
// again — that is what keeps a retry from invoicing the same sale twice.
export async function reportOrderToKpra(base44: any, order: any): Promise<KpraResult> {
  if (order?.tax_invoice_number && order?.tax_authority_used === 'kpra') {
    if (order.tax_status !== 'reported') {
      await base44.asServiceRole.entities.Order.update(order.id, { tax_status: 'reported' });
    }
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number };
  }
  if (order?.tax_status === 'reported' && order?.tax_authority_used === 'kpra') {
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number || '' };
  }
  if (order?.tax_response?.authority === 'kpra' && order?.tax_response?.status === 'reported') {
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number || '' };
  }

  const creds = (await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: order.vendor_id }))[0];
  if (!creds?.kpra_enabled) {
    return { status: 'not_sent', skipped: true, reason: 'kpra_disabled' };
  }
  if (!creds?.kpra_pos_id || !creds?.kpra_key) {
    return { status: 'not_sent', skipped: true, reason: 'missing_credentials' };
  }

  const { payload, lineCount } = buildKpraPayload(order, creds);
  if (!lineCount) {
    return { status: 'not_sent', skipped: true, reason: 'no_items' };
  }

  const secrets = [String(creds.kpra_key || '')].filter(Boolean);
  console.log(`[KPRA] post (pos_id ${payload.pos_id}, key ${maskValue(creds.kpra_key)}) invoice ${payload.invoice_no}`);
  console.log('[KPRA] request', redactText(JSON.stringify({ ...payload, key: '••••' }), secrets));

  let res: Response;
  try {
    res = await fetch(KPRA_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    // Network failure / timeout: the sale stays printable with a local reference
    // and is retried later (the retry job picks up tax_status = 'queued').
    const provisional = await buildProvisionalRef(base44, order, creds);
    console.error('[KPRA] network failure:', err?.message || err);
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'kpra',
      tax_status: 'queued',
      tax_response: {
        authority: 'kpra',
        driver: 'reportInvoiceToKPRA',
        status: 'queued',
        stage: 'post',
        error: String(err?.message || err),
        provisional_ref: provisional,
        at: new Date().toISOString(),
      },
    });
    return { status: 'queued', stage: 'post', provisional_ref: provisional };
  }

  const raw = await res.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
  console.log(`[KPRA] response ${res.status}:`, redactText(raw.slice(0, 1000), secrets));

  if (res.ok) {
    // KPRA answers 201 with a transaction_id; the invoice number it expects on
    // the QR is our own invoice_no, so that is the fiscal number stored.
    const transactionId = String(data?.transaction_id ?? data?.transactionId ?? '').trim();
    const invoiceNumber = String(data?.invoice_no ?? payload.invoice_no).trim();
    // KPRA's QR encodes pos_id + invoice_no (its guide, "Generate QR Code").
    const qr = `${payload.pos_id}${invoiceNumber}`;
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'kpra',
      tax_status: 'reported',
      tax_invoice_number: invoiceNumber,
      tax_qr_payload: qr,
      tax_response: {
        authority: 'kpra',
        driver: 'reportInvoiceToKPRA',
        status: 'reported',
        invoice_number: invoiceNumber,
        transaction_id: transactionId,
        pos_id: String(payload.pos_id),
        response: redactDeep(data, secrets),
        at: new Date().toISOString(),
      },
    });
    return { status: 'reported', invoice_number: invoiceNumber, qr_payload: qr };
  }

  // KPRA rejected the invoice: record it, never block the order. The stored
  // answer carries no key — KPRA can echo the request back in its error text.
  const errors = kpraErrors(data, res.status, secrets);
  const safeResponse = redactDeep(data, secrets);
  await base44.asServiceRole.entities.Order.update(order.id, {
    tax_authority_used: 'kpra',
    tax_status: 'failed',
    tax_response: {
      authority: 'kpra',
      driver: 'reportInvoiceToKPRA',
      status: 'failed',
      stage: 'post',
      http_status: res.status,
      errors,
      response: safeResponse,
      at: new Date().toISOString(),
    },
  });
  return { status: 'failed', stage: 'post', http_status: res.status, errors, response: safeResponse };
}

// ── CONNECTION TEST ─────────────────────────────────────────────────────────
// Used by testKpraConnection (the settings card's "Test connection").
//
// KPRA has no validate endpoint and no sandbox, and it validates the BODY before
// it looks at the credentials (verified against the live endpoint: an incomplete
// body answers 400 "Missing field: invoice_no" for a correct key and a wrong one
// alike). Posting a complete invoice would record a REAL sale, so the probe does
// what can be done honestly:
//   • proves KPRA's endpoint is reachable and understands our request shape
//   • reports 401 / 403 as the credentials being refused
// and never records an invoice. The POS ID and key themselves are confirmed by
// the first real sale — which is what the card's message says.
export type KpraProbeResult = {
  ok: boolean;
  http_status?: number;
  reason?: 'missing_credentials' | 'unreachable' | 'invalid_credentials' | 'gateway_error' | 'rejected';
  message: string;
  errors?: string[];
  pos_id?: string;
};

export async function probeKpraConnection(creds: any): Promise<KpraProbeResult> {
  const posId = String(creds?.kpra_pos_id || '').trim();
  const key = String(creds?.kpra_key || '');
  const ntn = String(creds?.kpra_ntn || '').trim();

  if (!posId || !key) {
    return { ok: false, reason: 'missing_credentials', message: 'KPRA needs the POS ID and key — save both, then test again.' };
  }

  const secrets = [key].filter(Boolean);
  console.log(`[KPRA] connection test (pos_id ${posId}, key ${maskValue(key)})`);

  let res: Response;
  try {
    res = await fetch(KPRA_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      // Deliberately incomplete: no invoice_no / amounts, so KPRA validates the
      // credentials but never records an invoice.
      body: JSON.stringify({ ...(ntn ? { ntn } : {}), pos_id: posId, key }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    return {
      ok: false,
      reason: 'unreachable',
      message: `Could not reach KPRA: ${String(err?.message || err)}`,
      pos_id: posId,
    };
  }

  const raw = await res.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
  console.log(`[KPRA] connection test → ${res.status}:`, redactText(raw.slice(0, 500), secrets));

  const errors = kpraErrors(data, res.status, secrets);

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      http_status: res.status,
      reason: 'invalid_credentials',
      message: 'KPRA refused the POS ID and key. Check both with KPRA, then save and test again.',
      errors,
      pos_id: posId,
    };
  }
  if (res.status === 400 || res.status === 422) {
    return {
      ok: true,
      http_status: res.status,
      message: 'KPRA is reachable and accepted the request shape. KPRA has no validate call, so the POS ID and key themselves are confirmed by your first real invoice.',
      errors,
      pos_id: posId,
    };
  }
  if (res.ok) {
    return {
      ok: true,
      http_status: res.status,
      message: 'KPRA accepted the POS ID and key.',
      errors,
      pos_id: posId,
    };
  }
  return {
    ok: false,
    http_status: res.status,
    reason: res.status >= 500 ? 'gateway_error' : 'rejected',
    message: `KPRA answered HTTP ${res.status}. Try again; if it persists, confirm your access with KPRA.`,
    errors,
    pos_id: posId,
  };
}