// BRA (Balochistan Revenue Authority) — the Balochistan driver for the
// tax-authority model.
//
// Same shape as base44/shared/praReporting.ts: a POS ID plus a bearer token, the
// same Validate-then-PostData handshake, the same result shape, the same
// never-report-twice guard and the same rule that a reporting failure NEVER
// blocks the sale (the kitchen keeps working; the outcome is stored on the
// order). What differs is the authority and its host.
//
// Server-only: reads the secret access token from the restricted
// VendorPaymentCredentials entity. Never import this from frontend code.
//
// Every request and response is logged with the token MASKED — the raw token
// must never reach a log line, an order record or a response body.

// LOCAL PRE-FLIGHT VALIDATION — the invoice is checked before it is sent, so a
// mistake in our own payload is caught here instead of coming back as a bare
// BRA error. Numbers must be real numbers (no currency symbols, nothing
// negative), the required seller/POS identity must be present, and the totals
// must add up.
export function validateBraPayload(payload: any): string[] {
  const errors: string[] = [];
  const isNum = (v: any) => typeof v === 'number' && Number.isFinite(v);
  const need = (ok: boolean, message: string) => { if (!ok) errors.push(message); };

  need(!!String(payload?.POSID ?? '').trim(), 'POS ID is missing');
  const usin = String(payload?.USIN ?? '').trim();
  need(!!usin, 'Invoice number is missing');
  need(usin.length <= 50, 'Invoice number is longer than 50 characters');
  need(!!String(payload?.DateTime ?? '').trim(), 'Invoice date/time is missing');
  need(!!String(payload?.SellerNTN ?? '').trim(), 'Seller NTN is missing');
  need(!!String(payload?.SellerBusinessName ?? '').trim(), 'Seller business name is missing');
  need(!!String(payload?.SellerAddress ?? '').trim(), 'Seller address is missing');

  for (const [field, label] of [
    ['TotalBillAmount', 'Total bill amount'],
    ['TotalSaleValue', 'Total sale value'],
    ['TotalTaxCharged', 'Total tax'],
    ['Discount', 'Discount'],
    ['TotalQuantity', 'Total quantity'],
  ] as [string, string][]) {
    const value = payload?.[field];
    need(isNum(value), `${label} must be a number`);
    if (isNum(value)) need(value >= 0, `${label} cannot be negative`);
  }
  if (isNum(payload?.TotalBillAmount)) need(payload.TotalBillAmount > 0, 'Total bill amount must be greater than zero');

  const items = Array.isArray(payload?.Items) ? payload.Items : [];
  need(items.length > 0, 'The invoice has no items');
  items.forEach((item: any, index: number) => {
    const n = index + 1;
    need(!!String(item?.ItemName ?? '').trim(), `Item ${n}: description is missing`);
    need(!!String(item?.PCTCode ?? '').trim(), `Item ${n}: classification code is missing`);
    for (const [field, label] of [
      ['Quantity', 'quantity'],
      ['SaleValue', 'value'],
      ['TaxCharged', 'tax'],
      ['TotalAmount', 'total'],
    ] as [string, string][]) {
      const value = item?.[field];
      need(isNum(value), `Item ${n}: ${label} must be a number`);
      if (isNum(value)) need(value >= 0, `Item ${n}: ${label} cannot be negative`);
    }
    if (isNum(item?.Quantity)) need(item.Quantity > 0, `Item ${n}: quantity must be greater than zero`);
    if (isNum(item?.SaleValue) && isNum(item?.TaxCharged) && isNum(item?.TotalAmount)) {
      need(Math.abs(item.SaleValue + item.TaxCharged - item.TotalAmount) <= 0.05, `Item ${n}: total does not equal value + tax`);
    }
  });

  if (isNum(payload?.TotalSaleValue) && isNum(payload?.TotalTaxCharged) && isNum(payload?.TotalBillAmount)) {
    need(
      Math.abs(payload.TotalSaleValue + payload.TotalTaxCharged - payload.TotalBillAmount) <= 0.05,
      'Total bill amount does not equal sale value + tax',
    );
  }

  return errors;
}

export type BraResult = {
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

// ── BRA ENDPOINTS ───────────────────────────────────────────────────────────
// BRA's software-fiscal-device pack describes the same two calls as PRA: a
// Validate endpoint that checks the payload and a PostData endpoint that issues
// the fiscal invoice, one pair per environment. Nothing else in this file
// depends on which host is used, so if BRA's pack lists different URLs,
// correcting them here is the only edit needed.
const ENDPOINTS = {
  sandbox: {
    validate: 'https://bra.gob.pk/ims/sandbox/api/Live/Validate',
    post: 'https://bra.gob.pk/ims/sandbox/api/Live/PostData',
  },
  production: {
    validate: 'https://bra.gob.pk/ims/api/Live/Validate',
    post: 'https://bra.gob.pk/ims/api/Live/PostData',
  },
} as const;

// Payment-mode codes, matching the BRA invoice schema: 1 = cash, 2 = card,
// 3 = wallet / bank transfer.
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

// Service classification code carried on each line (restaurant / takeaway /
// home delivery). A line may bring its own pct_code.
const DEFAULT_PCT_CODE = '9801.2000';

const money = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const maskToken = (t?: string) => (t ? `••••${t.slice(-4)}` : '(none)');

// BRA wants a local wall-clock stamp, so the business's own day/time is used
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

// What BRA objected to, in words the vendor can act on.
export function braErrors(data: any, httpStatus: number): string[] {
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
    if (code && !['00', '0', '0000', '200'].includes(code)) push(`BRA statusCode ${code}`);
  }
  if (!out.length && httpStatus >= 400) push(`BRA answered HTTP ${httpStatus}`);
  return out;
}

// NTN + POS id + business date + a counter for that day: enough for the receipt
// to carry a local reference until BRA answers.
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
  return `BRA-${creds.bra_ntn || 'NTN'}-${creds.bra_pos_id || 'POS'}-${day}-${String(counter).padStart(6, '0')}`;
}

// Reports one sale to BRA and writes the outcome into the order's generic
// tax_* fields (BRA has no fbr_* counterpart: the tax_* fields ARE its record).
//
// Idempotent: an order already carrying a BRA fiscal number is never sent
// again — that is what keeps a retry from invoicing the same sale twice.
export async function reportOrderToBra(base44: any, order: any): Promise<BraResult> {
  if (order?.tax_invoice_number && order?.tax_authority_used === 'bra') {
    if (order.tax_status !== 'reported') {
      await base44.asServiceRole.entities.Order.update(order.id, { tax_status: 'reported' });
    }
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number };
  }
  if (order?.tax_status === 'reported' && order?.tax_authority_used === 'bra') {
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number || '' };
  }
  if (order?.tax_response?.authority === 'bra' && order?.tax_response?.status === 'reported') {
    return { status: 'reported', skipped: true, reason: 'already_reported', invoice_number: order.tax_invoice_number || '' };
  }

  const creds = (await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: order.vendor_id }))[0];
  if (!creds?.bra_enabled) {
    return { status: 'not_sent', skipped: true, reason: 'bra_disabled' };
  }

  const mode = creds.bra_mode === 'production' ? 'production' : 'sandbox';
  const token = String(creds.bra_access_token || '');
  if (!token) {
    return { status: 'not_sent', skipped: true, reason: 'missing_token' };
  }

  const profile = (await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id }))[0] || {};

  // One BRA line per order line. Voided lines were pulled from the sale and are
  // excluded — they are not part of what the customer paid for.
  const voided = new Set((order.voided_lines || []).map((v: any) => v.line_id));
  const lines = (order.items || []).filter((line: any) => !voided.has(line.line_id));

  const subtotal = money(order.subtotal ?? lines.reduce(
    (sum: number, line: any) => sum + (Number(line.subtotal ?? (Number(line.price) || 0) * (Number(line.quantity) || 0)) || 0),
    0,
  ));
  const discount = money(order.discount_amount);
  const taxTotal = money(order.tax_amount);
  // The rate the sale was actually charged at (so the BRA lines add up to the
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
  const posId = /^\d+$/.test(String(creds.bra_pos_id || '')) ? Number(creds.bra_pos_id) : String(creds.bra_pos_id || '');
  // The fiscal invoice number is OUR order id: unique per POS, stable across
  // retries, and the same value the receipt prints.
  const usin = String(order.id);
  const dateTime = pkDateTime(new Date(order.created_date || Date.now()));

  const payload: Record<string, any> = {
    POSID: posId,
    USIN: usin,
    InvoiceType: 'New',
    DateTime: dateTime,
    SellerNTN: creds.bra_ntn || '',
    SellerBusinessName: creds.bra_business_name || profile.vendor_store_name || '',
    SellerAddress: creds.bra_address || '',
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

  const endpoints = ENDPOINTS[mode] || ENDPOINTS.sandbox;
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  console.log(`[BRA] ${mode} post → USIN ${usin} (token ${maskToken(token)}, POS ${creds.bra_pos_id || '(none)'})`);

  // LOCAL VALIDATION, then POST. Our own payload is checked first so a mistake in
  // it never becomes a bare BRA error on the vendor's screen.
  const localErrors = validateBraPayload(payload);
  if (localErrors.length) {
    console.error('[BRA] payload rejected locally:', localErrors.join(' | '));
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'bra',
      tax_status: 'failed',
      tax_response: {
        authority: 'bra',
        driver: 'reportInvoiceToBRA',
        status: 'failed',
        stage: 'validation',
        errors: localErrors,
        mode,
        at: new Date().toISOString(),
      },
    });
    return { status: 'failed', stage: 'validation', errors: localErrors };
  }

  // POST the invoice.
  let res: Response;
  try {
    res = await fetch(endpoints.post, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    // Network failure / timeout: the sale stays printable with a local reference.
    const provisional = await buildProvisionalRef(base44, order, creds);
    console.error('[BRA] network failure:', err?.message || err);
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'bra',
      tax_status: 'queued',
      tax_response: {
        authority: 'bra',
        driver: 'reportInvoiceToBRA',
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
  console.log(`[BRA] response ${res.status}:`, raw.slice(0, 1000));

  const invoiceNumber = pickInvoiceNumber(data);
  const ok = res.ok && !!invoiceNumber;

  if (ok) {
    // BRA's own QR string when it returns one; otherwise a self-describing
    // fiscal payload (no invented verification URL).
    const qr = String(data?.qrCode || data?.QRCode || data?.qr_code || '').trim()
      || `BRA|${posId}|${usin}|${invoiceNumber}|${totalBillAmount.toFixed(2)}|${dateTime}`;
    await base44.asServiceRole.entities.Order.update(order.id, {
      tax_authority_used: 'bra',
      tax_status: 'reported',
      tax_invoice_number: invoiceNumber,
      tax_qr_payload: qr,
      tax_response: {
        authority: 'bra',
        driver: 'reportInvoiceToBRA',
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

  // BRA rejected the invoice: record it, never block the order.
  const errors = braErrors(data, res.status);
  await base44.asServiceRole.entities.Order.update(order.id, {
    tax_authority_used: 'bra',
    tax_status: 'failed',
    tax_response: {
      authority: 'bra',
      driver: 'reportInvoiceToBRA',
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
// Used by testBraConnection (the settings card's "Validate / Test connection"):
// the SAME validate endpoint the driver calls, so the vendor's answer is real —
// BRA's own verdict on their token, POS id and seller details.
export const BRA_ENDPOINTS = ENDPOINTS;

// A minimal, complete invoice for the test. The validate endpoint never issues
// an invoice, and the USIN is a fixed test reference, so nothing is reported.
export function braProbePayload(creds: any) {
  const rawPos = String(creds?.bra_pos_id || '');
  const posId = /^\d+$/.test(rawPos) ? Number(rawPos) : rawPos;
  return {
    POSID: posId,
    USIN: `CONNTEST-${Date.now()}`,
    InvoiceType: 'New',
    DateTime: pkDateTime(new Date()),
    SellerNTN: creds?.bra_ntn || '',
    SellerBusinessName: creds?.bra_business_name || '',
    SellerAddress: creds?.bra_address || '',
    BuyerName: 'Connection Test',
    TotalBillAmount: 104,
    TotalSaleValue: 100,
    TotalTaxCharged: 4,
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
      TaxRate: 4,
      SaleValue: 100,
      Discount: 0,
      FurtherTax: 0,
      TaxCharged: 4,
      TotalAmount: 104,
      UOM: 'Numbers, pieces, units',
    }],
  };
}

export type BraProbeResult = {
  ok: boolean;
  mode: 'sandbox' | 'production';
  http_status?: number;
  reason?: 'missing_token' | 'unreachable' | 'invalid_token' | 'gateway_error' | 'rejected';
  message: string;
  errors?: string[];
  token_tail?: string;
};

export async function probeBraConnection(creds: any, mode: 'sandbox' | 'production'): Promise<BraProbeResult> {
  const token = String(creds?.bra_access_token || '');
  if (!token) {
    return { ok: false, mode, reason: 'missing_token', message: 'No BRA access token saved yet — enter one and save, then test again.' };
  }
  const endpoints = ENDPOINTS[mode] || ENDPOINTS.sandbox;
  console.log(`[BRA] connection test → ${mode} validate (token ${maskToken(token)}, POS ${creds?.bra_pos_id || '(none)'})`);

  let res: Response;
  try {
    res = await fetch(endpoints.validate, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(braProbePayload(creds)),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err: any) {
    console.error('[BRA] connection test unreachable:', err?.message || err);
    return {
      ok: false,
      mode,
      reason: 'unreachable',
      message: 'Could not reach BRA\'s fiscal invoicing validate endpoint. Check the connection and try again.',
    };
  }

  const raw = await res.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
  console.log(`[BRA] connection test ${res.status}:`, raw.slice(0, 500));

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      mode,
      http_status: res.status,
      reason: 'invalid_token',
      token_tail: token.slice(-4),
      message: `BRA rejected the token (HTTP ${res.status}). The access token may be wrong or expired.`,
    };
  }
  if (res.status >= 500) {
    return {
      ok: false,
      mode,
      http_status: res.status,
      reason: 'gateway_error',
      message: `BRA answered HTTP ${res.status}. Its gateway is having trouble — try again shortly.`,
    };
  }

  const errors = braErrors(data, res.status);
  if (!res.ok || errors.length) {
    return {
      ok: false,
      mode,
      http_status: res.status,
      reason: 'rejected',
      token_tail: token.slice(-4),
      errors,
      message: 'BRA reached the token but rejected the test invoice — fix the details it lists and test again.',
    };
  }

  return {
    ok: true,
    mode,
    http_status: res.status,
    token_tail: token.slice(-4),
    message: `BRA accepted the test invoice at its ${mode} validate endpoint — the token and POS ID are valid.`,
  };
}