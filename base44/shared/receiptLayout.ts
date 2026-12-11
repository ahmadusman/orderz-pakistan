// Receipt layout builder — produces a normalized ReceiptDoc that both the
// ESC/POS byte builder (network/bridge) and the browser HTML renderer consume.
// Pure and dependency-free so it runs in the edge runtime and the browser.

export type Align = 0 | 1 | 2;
export type ReceiptType = "kitchen" | "receipt" | "rider" | "test";

export interface Line {
  text: string;
  align?: Align;        // 0 left, 1 center, 2 right
  bold?: boolean;
  size?: "normal" | "tall" | "wide" | "xl";
  rtl?: boolean;        // render right-to-left (Arabic/Urdu)
  cut?: boolean;        // cut after this line
  drawer?: boolean;     // kick cash drawer with this line
  feed?: number;        // blank lines after
  fbr?: boolean;        // FBR block line — the HTML renderer swaps it for logo + QR
  pra?: boolean;        // PRA (Punjab e-IMS) block line — same treatment
  srb?: boolean;        // SRB (Sindh cloud POS) block line — same treatment
}

export interface ReceiptDoc {
  type: ReceiptType;
  width: "80mm" | "58mm";
  currency: string;
  lines: Line[];
  meta: {
    orderNumber?: string;
    receiptType: ReceiptType;
    isReprint?: boolean;
    isChanged?: boolean;
    fbr?: FbrBlock | null;
    pra?: PraBlock | null;
    srb?: SrbBlock | null;
  };
}

// FBR Digital Invoicing block (Pakistan instance). Mirrors src/lib/fbrReceipt.js:
// reported → invoice number + QR + verify line; queued → provisional ref;
// failed/not_sent → nothing at all.
export interface FbrBlock {
  status: "reported" | "queued";
  invoiceNumber?: string;
  qrPayload?: string;
  provisionalRef?: string;
}

export function fbrMeta(o: any): FbrBlock | null {
  const status = o?.fbr_status || "not_sent";
  if (status === "reported" && o?.fbr_invoice_number) {
    return { status: "reported", invoiceNumber: o.fbr_invoice_number, qrPayload: o.fbr_qr_payload || o.fbr_invoice_number };
  }
  if (status === "queued") return { status: "queued", provisionalRef: o?.fbr_provisional_ref || "" };
  return null;
}

export function fbrLines(fbr: FbrBlock | null, cols: number): Line[] {
  if (!fbr) return [];
  const dash: Line = { text: "-".repeat(cols) };
  if (fbr.status === "reported") {
    return [
      dash,
      { text: `FBR Invoice: ${fbr.invoiceNumber}`, align: 1, bold: true, fbr: true },
      { text: "Verify this invoice on the Tax Asaan app or SMS the invoice number to 9966.", align: 1, fbr: true },
    ];
  }
  return [
    dash,
    { text: `FBR pending: ${fbr.provisionalRef}`, align: 1, bold: true, fbr: true },
    { text: "FBR invoice pending — will be confirmed shortly.", align: 1, fbr: true },
  ];
}

// ── PRA (Punjab e-IMS) ──────────────────────────────────────────────────────
// Mirrors src/lib/praReceipt.js: reported → fiscal number + QR + verify line;
// queued → provisional USIN + pending line; failed/not_sent → nothing.
export interface PraBlock {
  status: "reported" | "queued";
  invoiceNumber?: string;
  qrPayload?: string;
  provisionalRef?: string;
}

export function praMeta(o: any): PraBlock | null {
  if (o?.tax_authority_used !== "pra") return null;
  const status = o?.tax_status || "not_sent";
  if (status === "reported" && o?.tax_invoice_number) {
    return { status: "reported", invoiceNumber: o.tax_invoice_number, qrPayload: o.tax_qr_payload || o.tax_invoice_number };
  }
  if (status === "queued") return { status: "queued", provisionalRef: o?.tax_response?.provisional_ref || "" };
  return null;
}

export function praLines(pra: PraBlock | null, cols: number): Line[] {
  if (!pra) return [];
  const dash: Line = { text: "-".repeat(cols) };
  if (pra.status === "reported") {
    return [
      dash,
      { text: `PRA Invoice: ${pra.invoiceNumber}`, align: 1, bold: true, pra: true },
      { text: "Verify this invoice with PRA.", align: 1, pra: true },
    ];
  }
  return [
    dash,
    { text: `PRA pending: ${pra.provisionalRef}`, align: 1, bold: true, pra: true },
    { text: "PRA invoice pending — will be confirmed shortly.", align: 1, pra: true },
  ];
}

// ── SRB (Sindh Revenue Board cloud POS) ─────────────────────────────────────
// Mirrors src/lib/srbReceipt.js: reported → fiscal number + the QR SRB issued
// (its QRCodeLink, printed as-is) + eSRB verify line; queued → provisional
// invoice id + pending line; failed/not_sent → nothing.
export interface SrbBlock {
  status: "reported" | "queued";
  invoiceNumber?: string;
  qrUrl?: string;
  provisionalRef?: string;
}

// Only an http(s) URL SRB returned is a printable QR image.
function srbQrUrl(value: any): string {
  const url = String(value || "").trim();
  return /^https?:\/\//i.test(url) ? url : "";
}

export function srbMeta(o: any): SrbBlock | null {
  if (o?.tax_authority_used !== "srb") return null;
  const status = o?.tax_status || "not_sent";
  if (status === "reported" && o?.tax_invoice_number) {
    return { status: "reported", invoiceNumber: o.tax_invoice_number, qrUrl: srbQrUrl(o.tax_qr_payload) };
  }
  if (status === "queued") return { status: "queued", provisionalRef: o?.tax_response?.provisional_ref || "" };
  return null;
}

export function srbLines(srb: SrbBlock | null, cols: number): Line[] {
  if (!srb) return [];
  const dash: Line = { text: "-".repeat(cols) };
  if (srb.status === "reported") {
    return [
      dash,
      { text: `SRB Invoice: ${srb.invoiceNumber}`, align: 1, bold: true, srb: true },
      { text: "Verify on the eSRB app, the SRB website, or SMS the invoice number to 9697.", align: 1, srb: true },
    ];
  }
  return [
    dash,
    { text: `SRB pending: ${srb.provisionalRef}`, align: 1, bold: true, srb: true },
    { text: "SRB invoice pending.", align: 1, srb: true },
  ];
}

// Names the bill uses for the tax authority (mirrors src/lib/receiptLayout.js).
const AUTHORITY_SHORT: Record<string, string> = { fbr: "FBR", pra: "PRA", srb: "SRB", kpra: "KPRA", bra: "BRA" };

// Tax line label, e.g. "PRA sales tax (8%)": the rate the sale was actually
// charged at, named after the authority that charged it.
function taxLabel(o: any, profile: any): string {
  const base = Math.max(0, (Number(o?.subtotal) || 0) - (Number(o?.discount_amount) || 0));
  const pct = base > 0 ? Math.round(((Number(o?.tax_amount) || 0) / base) * 10000) / 100 : 0;
  const authority = AUTHORITY_SHORT[String(o?.tax_authority_used || "").toLowerCase()]
    || AUTHORITY_SHORT[String(profile?.tax_authority || "").toLowerCase()]
    || "";
  if (authority && pct > 0) return `${authority} sales tax (${pct}%)`;
  return `${profile?.vendor_tax?.name || "Tax"}${pct > 0 ? ` (${pct}%)` : ""}`;
}

export interface VendorProfileLite {
  vendor_store_name?: string;
  vendor_currency?: string;
  vendor_timezone?: string;
  vendor_phone?: string;
  vendor_email?: string;
  vendor_location?: { address?: string };
  vendor_tax?: { name?: string; percentage?: number };
  vendor_whatsapp?: string;
}

export interface PrintTemplates {
  kitchen?: { show_time?: boolean; show_order_type?: boolean; large_order_number?: boolean };
  receipt?: { show_logo?: boolean; show_tax_id?: boolean; footer_text?: string; show_review_qr?: boolean; social_handles?: string };
  rider?: { show_maps_qr?: boolean; large_cash?: boolean };
}

const COLS: Record<string, number> = { "80mm": 48, "58mm": 32 };

export function colsFor(width: string): number { return COLS[width] || 48; }

export function money(n: number | null | undefined, currency: string): string {
  const v = Number(n || 0);
  return `${currency} ${v.toFixed(2)}`;
}

function fmtTime(iso: string | null | undefined, tz: string | null | undefined): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: tz || "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
    }).format(new Date(iso || Date.now()));
  } catch {
    return new Date(iso || Date.now()).toLocaleString();
  }
}

export function orderTypeLabel(o: any): string {
  const t = o.order_type || o.delivery_type;
  if (o.table_number) return `TABLE ${o.table_number}`;
  if (t === "delivery") return "DELIVERY";
  if (t === "pickup") return "PICKUP";
  if (t === "dine_in") return "DINE-IN";
  if (t === "counter") return "COUNTER";
  if (t === "kiosk") return "KIOSK";
  return "ORDER";
}

function wrap(text: string, width: number): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const raw of String(text).split("\n")) {
    let line = raw;
    while (line.length > width) {
      out.push(line.slice(0, width));
      line = line.slice(width);
    }
    out.push(line);
  }
  return out;
}

function padLine(left: string, right: string, width: number): string {
  const l = left || "";
  const r = right || "";
  const gap = Math.max(1, width - l.length - r.length);
  return l + " ".repeat(gap) + r;
}

// ── Kitchen ticket ──
export function buildKitchenTicket(o: any, profile: VendorProfileLite, width: "80mm" | "58mm", opts: { isReprint?: boolean; isChanged?: boolean; templates?: PrintTemplates } = {}): ReceiptDoc {
  const cols = colsFor(width);
  const t = opts.templates?.kitchen || {};
  const lines: Line[] = [];

  if (opts.isReprint) lines.push({ text: "** REPRINT **", align: 1, bold: true, size: "wide" });
  if (opts.isChanged) lines.push({ text: "** ORDER CHANGED **", align: 1, bold: true, size: "wide" });

  const big = t.large_order_number !== false;
  lines.push({ text: `#${o.order_number || ""}`, align: 1, bold: true, size: big ? "xl" : "wide", feed: 1 });

  if (t.show_order_type !== false) lines.push({ text: orderTypeLabel(o), align: 1, bold: true, size: "wide" });
  if (t.show_time !== false) lines.push({ text: `Placed ${fmtTime(o.created_date, profile.vendor_timezone)}` });
  if (o.is_scheduled && o.scheduled_for) lines.push({ text: `Requested ${fmtTime(o.scheduled_for, profile.vendor_timezone)}`, bold: true });
  lines.push({ text: "-".repeat(cols) });

  const items = o.items || [];
  for (const it of items) {
    const name = [it.name, it.variation ? `(${it.variation})` : ""].filter(Boolean).join(" ");
    const rtl = /[\u0600-\u06FF]/.test(name);
    lines.push({ text: `${it.quantity}x  ${name}`, bold: true, size: "tall", rtl });
    if (Array.isArray(it.addons)) for (const a of it.addons) lines.push({ text: `    - ${a}`, rtl: /[\u0600-\u06FF]/.test(String(a)) });
  }

  if (o.notes) {
    lines.push({ text: "-".repeat(cols) });
    lines.push({ text: "NOTE:", bold: true });
    lines.push({ text: o.notes, bold: true, rtl: /[\u0600-\u06FF]/.test(o.notes) });
  }

  const fbr = fbrMeta(o);
  if (fbr) lines.push(...fbrLines(fbr, cols));
  lines.push({ text: "", feed: 2 });
  lines.push({ text: "", cut: true, drawer: false });
  return { type: "kitchen", width, currency: profile.vendor_currency || "PKR", lines, meta: { orderNumber: o.order_number, receiptType: "kitchen", isReprint: opts.isReprint, isChanged: opts.isChanged, fbr } };
}

// ── Customer receipt ──
export function buildCustomerReceipt(o: any, profile: VendorProfileLite, width: "80mm" | "58mm", opts: { isReprint?: boolean; templates?: PrintTemplates; taxId?: string; taxIdLabel?: string; kickDrawer?: boolean; isBill?: boolean } = {}): ReceiptDoc {
  const cols = colsFor(width);
  const t = opts.templates?.receipt || {};
  const lines: Line[] = [];

  if (opts.isReprint) lines.push({ text: "** REPRINT **", align: 1, bold: true });

  if (t.show_logo !== false && (profile as any).vendor_logo_url) lines.push({ text: "[logo]", align: 1 });
  lines.push({ text: profile.vendor_store_name || "Restaurant", align: 1, bold: true, size: "wide" });
  if (profile.vendor_phone) lines.push({ text: profile.vendor_phone, align: 1 });
  if (profile.vendor_location?.address) lines.push({ text: profile.vendor_location.address, align: 1 });
  if (t.show_tax_id && opts.taxId) lines.push({ text: `${opts.taxIdLabel || "Tax ID"}: ${opts.taxId}`, align: 1 });
  lines.push({ text: "-".repeat(cols) });

  // Pre-payment bill banner — unmistakable on the paper, so a guest can never
  // mistake the bill for a paid receipt.
  if (opts.isBill) lines.push({ text: "** CUSTOMER BILL - NOT PAID **", align: 1, bold: true });
  lines.push({ text: `Order #${o.order_number || ""}`, bold: true });
  lines.push({ text: fmtTime(o.created_date, profile.vendor_timezone) });
  lines.push({ text: orderTypeLabel(o) });
  if (o.customer_name) lines.push({ text: `Customer: ${o.customer_name}` });
  if (o.customer_phone) lines.push({ text: `Phone: ${o.customer_phone}` });
  if (o.order_type === "delivery" && o.customer_address) lines.push({ text: `Address: ${o.customer_address}`, feed: 1 });
  lines.push({ text: "-".repeat(cols) });

  for (const it of o.items || []) {
    const name = [it.name, it.variation ? `(${it.variation})` : ""].filter(Boolean).join(" ");
    lines.push({ text: padLine(`${it.quantity}x ${name}`, money(it.subtotal, profile.vendor_currency || "PKR"), cols) });
    if (Array.isArray(it.addons)) for (const a of it.addons) lines.push({ text: `    ${a}` });
  }
  lines.push({ text: "-".repeat(cols) });

  lines.push({ text: padLine("Subtotal", money(o.subtotal, profile.vendor_currency || "PKR"), cols) });
  if (o.discount_amount > 0) lines.push({ text: padLine(`Discount${o.coupon_code ? ` (${o.coupon_code})` : ""}`, "-" + money(o.discount_amount, profile.vendor_currency || "PKR"), cols) });
  if (o.delivery_fee > 0) lines.push({ text: padLine("Delivery", money(o.delivery_fee, profile.vendor_currency || "PKR"), cols) });
  if (o.tax_amount > 0) lines.push({ text: padLine(taxLabel(o, profile), money(o.tax_amount, profile.vendor_currency || "PKR"), cols) });
  if (o.packaging_fee > 0) lines.push({ text: padLine("Packaging", money(o.packaging_fee, profile.vendor_currency || "PKR"), cols) });
  lines.push({ text: padLine("TOTAL", money(o.total_amount, profile.vendor_currency || "PKR"), cols), bold: true, size: "tall" });

  const cod = (o.payment_method || "cash") === "cash";
  if (opts.isBill) {
    // A bill carries no payment state — an explicit due marker instead.
    lines.push({ text: "BILL - amount due at counter", bold: true });
  } else {
    const paid = o.payment_status === "paid";
    lines.push({ text: `Payment: ${(o.payment_method || "cash").toUpperCase()} - ${paid ? "PAID" : cod ? "CASH ON DELIVERY" : "UNPAID"}`, bold: true });
  }

  lines.push({ text: "-".repeat(cols) });
  const footer = t.footer_text || "Thank you for your visit!";
  for (const l of wrap(footer, cols)) lines.push({ text: l, align: 1 });
  if (t.show_review_qr) lines.push({ text: "[review-qr]", align: 1 });
  if (t.social_handles) lines.push({ text: t.social_handles, align: 1 });

  const fbr = fbrMeta(o);
  if (fbr) lines.push(...fbrLines(fbr, cols));
  // PRA (Punjab e-IMS) fiscal block: only when reported or queued.
  const pra = praMeta(o);
  if (pra) lines.push(...praLines(pra, cols));
  // SRB (Sindh cloud POS) fiscal block: only when reported or queued.
  const srb = srbMeta(o);
  if (srb) lines.push(...srbLines(srb, cols));

  // Kick the drawer when this is a completed cash sale (opts.kickDrawer) or a
  // cash-on-delivery receipt (cod). Card/digital sales pass neither unless the
  // vendor explicitly enabled drawer_on_card.
  // A bill never kicks the drawer — nothing has been paid yet.
  lines.push({ text: "", feed: 2, cut: true, drawer: !opts.isBill && !!(opts.kickDrawer || cod) });
  return { type: "receipt", width, currency: profile.vendor_currency || "PKR", lines, meta: { orderNumber: o.order_number, receiptType: opts.isBill ? "bill" : "receipt", isReprint: opts.isReprint, fbr, pra, srb } };
}

// ── Rider / delivery slip ──
export function buildRiderSlip(o: any, profile: VendorProfileLite, width: "80mm" | "58mm", opts: { templates?: PrintTemplates; riders?: any[] } = {}): ReceiptDoc {
  const cols = colsFor(width);
  const t = opts.templates?.rider || {};
  const lines: Line[] = [];

  lines.push({ text: "DELIVERY SLIP", align: 1, bold: true, size: "wide" });
  lines.push({ text: `Order #${o.order_number || ""}`, align: 1, bold: true, size: "xl", feed: 1 });

  lines.push({ text: "Customer:", bold: true });
  lines.push({ text: o.customer_name || "", size: "tall", bold: true });
  if (o.customer_phone) lines.push({ text: o.customer_phone, size: "tall", bold: true });
  lines.push({ text: "-".repeat(cols) });

  lines.push({ text: "Deliver to:", bold: true });
  if (o.customer_address) {
    for (const l of wrap(o.customer_address, cols)) lines.push({ text: l, bold: true });
  }
  if (o.notes) lines.push({ text: `Instructions: ${o.notes}` });
  if (t.show_maps_qr !== false && o.customer_address) lines.push({ text: `[maps-qr:https://maps.google.com/?q=${encodeURIComponent(o.customer_address)}]`, align: 1 });
  lines.push({ text: "-".repeat(cols) });

  const cod = (o.payment_method || "cash") === "cash" && o.payment_status !== "paid";
  lines.push({ text: orderTypeLabel(o) });
  lines.push({ text: `Payment: ${(o.payment_method || "cash").toUpperCase()} - ${o.payment_status === "paid" ? "PAID" : "UNPAID"}` });
  if (cod) {
    lines.push({ text: "-".repeat(cols) });
    lines.push({ text: "CASH TO COLLECT", align: 1, bold: true });
    lines.push({ text: money(o.total_amount, profile.vendor_currency || "PKR"), align: 1, bold: true, size: "xl", feed: 1 });
  }
  lines.push({ text: `Items: ${(o.items || []).reduce((n: number, i: any) => n + (i.quantity || 0), 0)}` });
  // Roster fallback: legacy assignments carry only delivery_rider_id —
  // resolve the name so a slip for an already-assigned order shows the rider.
  const riderName: string | undefined = o.delivery_rider_name
    || ((opts.riders || []).find((r: any) => r.id === o.delivery_rider_id) || {}).name;
  if (riderName) lines.push({ text: `Rider: ${riderName}` });

  lines.push({ text: "", feed: 2, cut: true });
  return { type: "rider", width, currency: profile.vendor_currency || "PKR", lines, meta: { orderNumber: o.order_number, receiptType: "rider" } };
}

export function buildTestPage(profile: VendorProfileLite, width: "80mm" | "58mm"): ReceiptDoc {
  const cols = colsFor(width);
  const lines: Line[] = [
    { text: profile.vendor_store_name || "Test", align: 1, bold: true, size: "wide" },
    { text: "TEST PAGE", align: 1, bold: true },
    { text: "-".repeat(cols) },
    { text: "OrderFlow thermal print test" },
    { text: `Paper: ${width} · Columns: ${cols}` },
    { text: "Latin: Hello World" },
    { text: "اردو: السالم علیکم", rtl: true },
    { text: "1234567890" },
    { text: "-".repeat(cols) },
    { text: "If this prints, the connection works.", align: 1 },
    { text: "", feed: 2, cut: true },
  ];
  return { type: "test", width, currency: profile.vendor_currency || "PKR", lines, meta: { receiptType: "test" } };
}