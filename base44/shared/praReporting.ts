// PRA (Punjab e-IMS) — the Punjab driver for the tax-authority model.
//
// Mirrors base44/shared/fbrReporting.ts: same result shape, the same
// never-report-twice guard and the same rule that a reporting failure NEVER
// blocks the sale (the kitchen keeps working; the outcome is stored on the
// order). What differs is the authority: PRA's eIMS invoice model, its
// Validate/PostData endpoints and its payment-mode codes.
//
// Server-only: reads the secret access token from the restricted
// VendorPaymentCredentials entity. Never import this from frontend code.
//
// Every request and response is logged with the token MASKED — the raw token
// must never reach a log line, an order record or a response body.

export type PraResult = {
  status: 'reported' | 'failed' | 'queued' | 'not_sent';
  skipped?: boolean;
  reason?: string;
  invoice_number?: string;
  qr_payload?: string;
  provisional_ref?: string;
  http_status?: number;
  stage?: 'validation' | 'post';
  errors?: string[];
  response?: any;
};

// ── PRA eIMS ENDPOINTS ──────────────────────────────────────────────────────
// Taken from PRA's onboarding pack (POS Component / eIMS integration manual):
// the same two calls exist on a sandbox and a live host. Nothing else in this
// file depends on which host is used, so if PRA's pack lists different URLs,
// correcting them here is the only edit needed.
const ENDPOINTS = {
  sandbox: {
    validate: 'https://ims.pral.com.pk/ims/sandbox/api/Live/Validate',
    post: 'https://ims.pral.com.pk/ims/sandbox/api/Live/PostData',
  },
  production: {
    validate: 'https://ims.pral.com.pk/ims/api/Live/Validate',
    post: 'https://ims.pral.com.pk/ims/api/Live/PostData',
  },
} as const;

// PRA's payment-mode codes: 1 = cash, 2 = card, 3 = wallet / bank transfer.
const PAYMENT_MODE_CODES: Record<string, number> = {
  cash: 1,
  cod: 1,
  cash_on_delivery: 1,
  counter_cash: 1,
  cash_delivery: 1,
  card: 2,
  credit_card: 2,
  debit_card: 2,
  stripe: 2,
  square: 2,
  moneris: 2,
  payfast: 2,
  card_on_delivery: 2,
  wallet: 3,
  jazzcash: 3,
  easypaisa: 3,
  raast: 3,
  bank_transfer: 3,
  paypal: 3,
};

// PRA's PCT (service classification) code for restaurant, takeaway and
// home-delivery services. A line may carry its own pct_code.
const DEFAULT_PCT_CODE = '9801.2000';

const money = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const maskToken = (t?: string) => (t ? `••••${t.slice(-4)}` : '(none)');

// PRA wants a local wall-clock stamp, so the business's own day/time is used
// (Asia/Karachi), not the server's UTC clock.
function pkDateTime(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`;
}

function pkDay(d: Date): string {
  return pkDateTime(d).slice(0, 10).replace(/-/g, '');
}

function pickInvoiceNumber(data: any): string {
  return String(
    data?.invoiceNumber ?? data?.InvoiceNumber ?? data?.invoiceNo ?? data?.InvoiceNo
    ?? data?.USIN ?? data?.usin ?? ''
  ).trim();
}

// What PRA objected to, in words the vendor can act on. PRA answers with
// statusCode/message/errors[]; a bare HTTP error is reported as such.
export function praErrors(data: any, httpStatus: number): string[] {
  const out: string[] = [];
  const push = (v: any) => {
    const s = String(v ?? '').trim();
    if (s && !out.includes(s)) out.push(s);
  };
  if (data && typeof data === 'object') {
    push(data.error);
    push(data.errorMessage);
    push(data.message);
    if (Array.isArray(data.errors)) {
      for (const e of data.errors) {
        if (typeof e === 'string') push(e);
        else push(e?.error || e?.message || e?.errorDescription || '');
      }
    }
    const code = String(data.statusCode ?? data.StatusCode ?? '').trim();
    if (code && !['00', '0', '0000', '200'].includes(code)) push(`PRA statusCode ${code}`);
  }
  if (!out.length && httpStatus >= 400) push(`PRA answered HTTP ${httpStatus}`);
  return out;
}

// PNTN + POS id + business date + a counter for that day: enough for the
// receipt to carry a local USIN until PRA answers.
async function buildProvisionalUsin(base44: any, order: any, creds: any): Promise<string> {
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
  return `PRA-${creds.pra_pntn || 'PNTN'}-${creds.pra_pos_id || 'POS'}-${day}-${String(counter).padStart(6, '0')}`;
}

// Reports one sale to PRA and writes the outcome into the order's generic
// tax_* fields (PRA has no fbr_* counterpart: the tax_* fields ARE its record).
//
// Idempotent: an order already carrying a PRA fiscal number is never sent
// again — that is what keeps a retry from invoicing the same sale twice.
export async function reportOrderToPra(base44: any, order: any): Promise<PraResult> {
  if (order?.tax_invoice_number && order?.tax_authority_used === 'pra') {
    if (order.tax_status !== 'reported') {
      await base44.asServiceRole.entities.Order.update(order.id, { tax_status: 'reported' });
    }
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number };
  }
  if (order?.tax_status === 'reported' && order?.tax_authority_used === 'pra') {
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number || '' };
  }
  // The same USIN is never posted twice: a sale PRA already invoiced stays
  // invoiced even if the fiscal number was cleared from the record afterwards.
  if (order?.tax_response?.authority === 'pra' && order?.tax_response?.status === 'reported') {
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number || '' };
  }

  const creds = (await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: order.vendor_id }))[0];
  if (!creds?.pra_enabled) {
    return { status: 'not_sent', skipped: true, reason: 'pra_disabled' };
  }

  const mode = creds.pra_mode === 'production' ? 'production' : 'sandbox';
  const token = String(creds.pra_access_token || '');
  if (!token) {
    return { status: 'not_sent', skipped: true, reason: 'missing_token' };
  }

  const profile = (await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id }))[0] || {};

  // One PRA line per order line. Voided lines were pulled from the sale and are
  // excluded — they are not part of what the customer paid for.
  const voided = new Set((order.voided_lines || []).map((v: any) => v.line_id));
  const lines = (order.items || []).filter((line: any) => !voided.has(line.line_id));

  const subtotal = money(order.subtotal ?? lines.reduce(
    (sum: number, line: any) => sum + (Number(line.subtotal ?? (Number(line.price) || 0) * (Number(line.quantity) || 0)) || 0),
    0,
  ));
  const discount = money(order.discount_amount);
  const taxTotal = money(order.tax_amount);
  // The rate the sale was actually charged at (so the PRA lines add up to the
  // bill); the store's configured rate is only a fallback for a tax-free sale.
  const rate = subtotal > 0 ? (taxTotal / subtotal) * 100 : (Number(profile?.vendor_tax?.percentage) || 0);
  const rateLabel = Math.round(rate * 100) / 100;

  const items = lines.map((line: any) => {
    const quantity = Number(line.quantity) || 0;
    const value = money(Number(line.subtotal ?? (Number(line.price) || 0) * quantity));
    const tax = money(value * (rate / 100));
    return {
      ItemCode: String(line.menu_item_id || line.line_id || '').slice(0, 50),
      ItemName: [line.name, line.variation].filter(Boolean).join(' — ').slice(0, 200) || 'Item',
      PCTCode: String(line.pct_code || line.pctCode || DEFAULT_PCT_CODE),
      Quantity: quantity,
      TaxRate: rateLabel,
      SaleValue: value,
      Discount: 0,
      FurtherTax: 0,
      TaxCharged: tax,
      TotalAmount: money(value + tax),
      UOM: 'Numbers, pieces, units',
    };
  });

  if (!items.length) {
    return { status: 'not_sent', skipped: true, reason: 'no_items' };
  }

  const totalSaleValue = money(subtotal - discount);
  const totalQuantity = items.reduce((sum: number, i: any) => sum + i.Quantity, 0);
  const totalBillAmount = money(totalSaleValue + taxTotal);
  const posId = /^\d+$/.test(String(creds.pra_pos_id || '')) ? Number(creds.pra_pos_id) : String(creds.pra_pos_id || '');
  const usin = String(order.order_number || order.id);
  const dateTime = pkDateTime(new Date(order.created_date || Date.now()));

  const payload: Record<string, any> = {
    POSID: posId,
    USIN: usin,
    InvoiceType: 'New',
    DateTime: dateTime,
    SellerNTN: creds.pra_pntn || '',
    SellerBusinessName: creds.pra_business_name || profile.vendor_store_name || '',
    SellerAddress: creds.pra_address || '',
    BuyerName: order.customer_name || 'Walk-in Customer',
    TotalBillAmount: totalBillAmount,
    TotalSaleValue: totalSaleValue,
    TotalTaxCharged: taxTotal,
    TotalQuantity: totalQuantity,
    Discount: discount,
    FurtherTax: 0,
    PaymentMode: PAYMENT_MODE_CODES[String(order.payment_method || '').trim().toLowerCase()] ?? 1,
    InvoiceRefNo: order.id,
    Items: items,
  };
  // Buyer identity only when the customer supplied it — a walk-in diner has none.
  if (order.customer_cnic) payload.BuyerCNIC = String(order.customer_cnic);
  if (order.customer_ntn) payload.BuyerNTN = String(order.customer_ntn);

  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' };
  const endpoints = ENDPOINTS[mode];

  console.log(`[PRA] reporting order ${order.id} (USIN ${usin}) → ${mode} (token ${maskToken(token)}, POS ${posId}, ${items.length} line(s), bill ${totalBillAmount})`);

  // Validate first: PRA runs the very same payload through its rules without
  // issuing an invoice, so its own objections reach the vendor before a posting
  // attempt instead of after a bare failure.
  let vres: Response;
  try {
    vres = await fetch(endpoints.validate, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    const provisional = await buildProvisionalUsin(base44, order, creds);
    console.error('[PRA] validation network failure:', err?.message || err);
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'pra',
      tax_status: 'queued',
      tax_response: {
        authority: 'pra',
        driver: 'reportInvoiceToPRA',
        status: 'queued',
        stage: 'validation',
        error: String(err?.message || err),
        provisional_ref: provisional,
        mode,
        at: new Date().toISOString(),
      },
    });
    return { status: 'queued', stage: 'validation', provisional_ref: provisional };
  }

  const vraw = await vres.text();
  let vdata: any = null;
  try { vdata = vraw ? JSON.parse(vraw) : null; } catch { vdata = { raw: vraw }; }
  console.log(`[PRA] validate ${vres.status}:`, vraw.slice(0, 1000));

  const validationErrors = praErrors(vdata, vres.status);
  if (validationErrors.length) {
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'pra',
      tax_status: 'failed',
      tax_response: {
        authority: 'pra',
        driver: 'reportInvoiceToPRA',
        status: 'failed',
        stage: 'validation',
        http_status: vres.status,
        errors: validationErrors,
        response: vdata,
        mode,
        at: new Date().toISOString(),
      },
    });
    return { status: 'failed', stage: 'validation', http_status: vres.status, errors: validationErrors, response: vdata };
  }

  let res: Response;
  try {
    res = await fetch(endpoints.post, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    // Network failure / timeout: the sale stays printable with a local USIN.
    const provisional = await buildProvisionalUsin(base44, order, creds);
    console.error('[PRA] network failure:', err?.message || err);
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'pra',
      tax_status: 'queued',
      tax_response: {
        authority: 'pra',
        driver: 'reportInvoiceToPRA',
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
  console.log(`[PRA] response ${res.status}:`, raw.slice(0, 1000));

  const invoiceNumber = pickInvoiceNumber(data);
  const ok = res.ok && !!invoiceNumber;

  if (ok) {
    // PRA's own QR string when it returns one; otherwise a self-describing
    // fiscal payload (no invented verification URL).
    const qr = String(data?.qrCode || data?.QRCode || data?.qr_code || '').trim()
      || `PRA|${posId}|${usin}|${invoiceNumber}|${totalBillAmount.toFixed(2)}|${dateTime}`;
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'pra',
      tax_status: 'reported',
      tax_invoice_number: invoiceNumber,
      tax_qr_payload: qr,
      tax_response: {
        authority: 'pra',
        driver: 'reportInvoiceToPRA',
        status: 'reported',
        invoice_number: invoiceNumber,
        usin,
        pos_id: String(posId),
        mode,
        response: data,
        at: new Date().toISOString(),
      },
    });
    return { status: 'reported', invoice_number: invoiceNumber, qr_payload: qr };
  }

  // PRA rejected the invoice: record it, never block the order.
  const errors = praErrors(data, res.status);
  await base44.asServiceRole.entities.Order.update(order.id, {
    tax_authority_used: 'pra',
    tax_status: 'failed',
    tax_response: {
      authority: 'pra',
      driver: 'reportInvoiceToPRA',
      status: 'failed',
      stage: 'post',
      http_status: res.status,
      errors,
      response: data,
      mode,
      at: new Date().toISOString(),
    },
  });
  return { status: 'failed', stage: 'post', http_status: res.status, errors, response: data };
}

// ── CONNECTION TEST ─────────────────────────────────────────────────────────
// Used by testPraConnection (the settings card's "Validate / Test connection"):
// the SAME validate endpoint the driver calls, so the vendor's answer is real —
// PRA's own verdict on their token, POS id and seller details.
export const PRA_ENDPOINTS = ENDPOINTS;

// A minimal, complete invoice for the test. The validate endpoint never issues
// an invoice, and the USIN is a fixed test reference, so nothing is reported.
export function praProbePayload(creds: any) {
  const rawPos = String(creds?.pra_pos_id || '');
  const posId = /^\d+$/.test(rawPos) ? Number(rawPos) : rawPos;
  return {
    POSID: posId,
    USIN: `CONNTEST-${Date.now()}`,
    InvoiceType: 'New',
    DateTime: pkDateTime(new Date()),
    SellerNTN: creds?.pra_pntn || '',
    SellerBusinessName: creds?.pra_business_name || '',
    SellerAddress: creds?.pra_address || '',
    BuyerName: 'Connection Test',
    TotalBillAmount: 108,
    TotalSaleValue: 100,
    TotalTaxCharged: 8,
    TotalQuantity: 1,
    Discount: 0,
    FurtherTax: 0,
    PaymentMode: 2,
    InvoiceRefNo: 'CONNECTION-TEST',
    Items: [{
      ItemCode: 'CONNTEST',
      ItemName: 'Connection test',
      PCTCode: DEFAULT_PCT_CODE,
      Quantity: 1,
      TaxRate: 8,
      SaleValue: 100,
      Discount: 0,
      FurtherTax: 0,
      TaxCharged: 8,
      TotalAmount: 108,
      UOM: 'Numbers, pieces, units',
    }],
  };
}

export type PraProbeResult = {
  ok: boolean;
  mode: 'sandbox' | 'production';
  http_status?: number;
  reason?: 'missing_token' | 'unreachable' | 'invalid_token' | 'gateway_error' | 'rejected';
  message: string;
  errors?: string[];
  token_tail?: string;
};

export async function probePraConnection(creds: any, mode: 'sandbox' | 'production'): Promise<PraProbeResult> {
  const token = String(creds?.pra_access_token || '');
  if (!token) {
    return { ok: false, mode, reason: 'missing_token', message: 'No PRA access token saved yet — enter one and save, then test again.' };
  }
  const endpoints = ENDPOINTS[mode] || ENDPOINTS.sandbox;
  console.log(`[PRA] connection test → ${mode} validate (token ${maskToken(token)}, POS ${creds?.pra_pos_id || '(none)'})`);

  let res: Response;
  try {
    res = await fetch(endpoints.validate, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(praProbePayload(creds)),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err: any) {
    console.error('[PRA] connection test unreachable:', err?.message || err);
    return {
      ok: false,
      mode,
      reason: 'unreachable',
      message: `Could not reach PRA's eIMS validate endpoint. Check the connection and try again.`,
    };
  }

  const raw = await res.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
  console.log(`[PRA] connection test ${res.status}:`, raw.slice(0, 500));

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      mode,
      http_status: res.status,
      reason: 'invalid_token',
      token_tail: token.slice(-4),
      message: `PRA rejected the token (HTTP ${res.status}). The access token may be wrong or expired, or the IP your sales are reported from is not whitelisted by PRA.`,
    };
  }
  if (res.status >= 500) {
    return {
      ok: false,
      mode,
      http_status: res.status,
      reason: 'gateway_error',
      message: `PRA answered HTTP ${res.status}. Its gateway is having trouble — try again shortly.`,
    };
  }

  const errors = praErrors(data, res.status);
  if (!res.ok || errors.length) {
    return {
      ok: false,
      mode,
      http_status: res.status,
      reason: 'rejected',
      token_tail: token.slice(-4),
      errors,
      message: 'PRA reached the token but rejected the test invoice — fix the details it lists and test again.',
    };
  }

  return {
    ok: true,
    mode,
    http_status: res.status,
    token_tail: token.slice(-4),
    message: `PRA accepted the test invoice at its ${mode} validate endpoint — the token, POS ID and reporting IP are valid.`,
  };
}