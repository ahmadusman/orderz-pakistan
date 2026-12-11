// Client mirror of base44/shared/receiptLayout.ts — pure JS, same builders.
// Kept in sync with the backend so the browser and the server build identical
// receipts. (Mirroring follows the app convention for shared modules that must
// run in both the edge runtime and the browser bundle.)

import { fbrReceiptMeta, fbrDocLines } from "@/lib/fbrReceipt";
import { praReceiptMeta, praDocLines } from "@/lib/praReceipt";
import { srbReceiptMeta, srbDocLines } from "@/lib/srbReceipt";
import { kpraReceiptMeta, kpraDocLines } from "@/lib/kpraReceipt";
import { braReceiptMeta, braDocLines } from "@/lib/braReceipt";

export const colsFor = (width) => ({ "80mm": 48, "58mm": 32 }[width] || 48);

export const money = (n, currency) => `${currency} ${(Number(n || 0)).toFixed(2)}`;

function fmtTime(iso, tz) {
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: tz || "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso || Date.now()));
  } catch { return new Date(iso || Date.now()).toLocaleString(); }
}

export function orderTypeLabel(o) {
  const t = o.order_type || o.delivery_type;
  if (o.table_number) return `TABLE ${o.table_number}`;
  if (t === "delivery") return "DELIVERY";
  if (t === "pickup") return "PICKUP";
  if (t === "dine_in") return "DINE-IN";
  if (t === "counter") return "COUNTER";
  if (t === "kiosk") return "KIOSK";
  return "ORDER";
}

function wrap(text, width) {
  if (!text) return [];
  const out = [];
  for (const raw of String(text).split("\n")) {
    let line = raw;
    while (line.length > width) { out.push(line.slice(0, width)); line = line.slice(width); }
    out.push(line);
  }
  return out;
}

function padLine(left, right, width) {
  const l = left || "", r = right || "";
  const gap = Math.max(1, width - l.length - r.length);
  return l + " ".repeat(gap) + r;
}

const rtl = (s) => /[\u0600-\u06FF]/.test(String(s || ""));

// Names the bill uses for the tax authority. Mirrors base44/shared/receiptLayout.ts.
const AUTHORITY_SHORT = { fbr: "FBR", pra: "PRA", srb: "SRB", kpra: "KPRA", bra: "BRA" };

// Tax line label, e.g. "PRA sales tax (8%)": the rate the sale was actually
// charged at, named after the authority that charged it.
function taxLabel(o, profile) {
  const base = Math.max(0, (Number(o.subtotal) || 0) - (Number(o.discount_amount) || 0));
  const pct = base > 0 ? Math.round(((Number(o.tax_amount) || 0) / base) * 10000) / 100 : 0;
  const authority = AUTHORITY_SHORT[String(o.tax_authority_used || "").toLowerCase()]
    || AUTHORITY_SHORT[String(profile.tax_authority || "").toLowerCase()]
    || "";
  if (authority && pct > 0) return `${authority} sales tax (${pct}%)`;
  return `${profile.vendor_tax?.name || "Tax"}${pct > 0 ? ` (${pct}%)` : ""}`;
}

export function buildKitchenTicket(o, profile, width, opts = {}) {
  const cols = colsFor(width);
  const t = opts.templates?.kitchen || {};
  const lines = [];
  if (opts.isReprint) lines.push({ text: "** REPRINT **", align: 1, bold: true, size: "wide" });
  if (opts.isChanged) lines.push({ text: "** ORDER CHANGED **", align: 1, bold: true, size: "wide" });
  const big = t.large_order_number !== false;
  lines.push({ text: `#${o.order_number || ""}`, align: 1, bold: true, size: big ? "xl" : "wide", feed: 1 });
  if (t.show_order_type !== false) lines.push({ text: orderTypeLabel(o), align: 1, bold: true, size: "wide" });
  if (t.show_time !== false) lines.push({ text: `Placed ${fmtTime(o.created_date, profile.vendor_timezone)}` });
  if (o.is_scheduled && o.scheduled_for) lines.push({ text: `Requested ${fmtTime(o.scheduled_for, profile.vendor_timezone)}`, bold: true });
  lines.push({ text: "-".repeat(cols) });
  for (const it of o.items || []) {
    const name = [it.name, it.variation ? `(${it.variation})` : ""].filter(Boolean).join(" ");
    lines.push({ text: `${it.quantity}x  ${name}`, bold: true, size: "tall", rtl: rtl(name) });
    if (Array.isArray(it.addons)) for (const a of it.addons) lines.push({ text: `    - ${a}`, rtl: rtl(a) });
  }
  if (o.notes) { lines.push({ text: "-".repeat(cols) }); lines.push({ text: "NOTE:", bold: true }); lines.push({ text: o.notes, bold: true, rtl: rtl(o.notes) }); }
  // FBR Digital Invoicing block (Pakistan): only when reported or queued.
  const fbr = fbrReceiptMeta(o);
  if (fbr) lines.push(...fbrDocLines(fbr, cols));
  lines.push({ text: "", feed: 2 });
  lines.push({ text: "", cut: true });
  return { type: "kitchen", width, currency: profile.vendor_currency || "PKR", lines, meta: { orderNumber: o.order_number, receiptType: "kitchen", isReprint: opts.isReprint, isChanged: opts.isChanged, fbr } };
}

export function buildCustomerReceipt(o, profile, width, opts = {}) {
  const _kickDrawer = !!opts.kickDrawer;
  const cols = colsFor(width);
  const t = opts.templates?.receipt || {};
  const cur = profile.vendor_currency || "PKR";
  const lines = [];
  if (opts.isReprint) lines.push({ text: "** REPRINT **", align: 1, bold: true });
  if (t.show_logo !== false && profile.vendor_logo_url) lines.push({ text: "[logo]", align: 1 });
  lines.push({ text: profile.vendor_store_name || "Restaurant", align: 1, bold: true, size: "wide" });
  if (profile.vendor_phone) lines.push({ text: profile.vendor_phone, align: 1 });
  if (profile.vendor_location?.address) lines.push({ text: profile.vendor_location.address, align: 1 });
  if (t.show_tax_id && opts.taxId) lines.push({ text: `${opts.taxIdLabel || "Tax ID"}: ${opts.taxId}`, align: 1 });
  lines.push({ text: "-".repeat(cols) });
  lines.push({ text: `Order #${o.order_number || ""}`, bold: true });
  lines.push({ text: fmtTime(o.created_date, profile.vendor_timezone) });
  lines.push({ text: orderTypeLabel(o) });
  if (o.customer_name) lines.push({ text: `Customer: ${o.customer_name}` });
  if (o.customer_phone) lines.push({ text: `Phone: ${o.customer_phone}` });
  if (o.order_type === "delivery" && o.customer_address) lines.push({ text: `Address: ${o.customer_address}`, feed: 1 });
  lines.push({ text: "-".repeat(cols) });
  for (const it of o.items || []) {
    const name = [it.name, it.variation ? `(${it.variation})` : ""].filter(Boolean).join(" ");
    lines.push({ text: padLine(`${it.quantity}x ${name}`, money(it.subtotal, cur), cols) });
    if (Array.isArray(it.addons)) for (const a of it.addons) lines.push({ text: `    ${a}` });
  }
  lines.push({ text: "-".repeat(cols) });
  lines.push({ text: padLine("Subtotal", money(o.subtotal, cur), cols) });
  if (o.discount_amount > 0) lines.push({ text: padLine(`Discount${o.coupon_code ? ` (${o.coupon_code})` : ""}`, "-" + money(o.discount_amount, cur), cols) });
  if (o.delivery_fee > 0) lines.push({ text: padLine("Delivery", money(o.delivery_fee, cur), cols) });
  if (o.tax_amount > 0) lines.push({ text: padLine(taxLabel(o, profile), money(o.tax_amount, cur), cols) });
  if (o.packaging_fee > 0) lines.push({ text: padLine("Packaging", money(o.packaging_fee, cur), cols) });
  lines.push({ text: padLine("TOTAL", money(o.total_amount, cur), cols), bold: true, size: "tall" });
  // Offline (provisional) receipts: say so small and under the total — if the
  // server later disagrees, the customer's receipt already said it might.
  if (opts.provisional) for (const l of wrap("Provisional - final total confirmed on sync", cols)) lines.push({ text: l, align: 1 });
  const paid = o.payment_status === "paid";
  const cod = (o.payment_method || "cash") === "cash";
  lines.push({ text: `Payment: ${(o.payment_method || "cash").toUpperCase()} - ${paid ? "PAID" : cod ? "CASH ON DELIVERY" : "UNPAID"}`, bold: true });
  lines.push({ text: "-".repeat(cols) });
  for (const l of wrap(t.footer_text || "Thank you for your visit!", cols)) lines.push({ text: l, align: 1 });
  if (t.show_review_qr) lines.push({ text: "[review-qr]", align: 1 });
  if (t.social_handles) lines.push({ text: t.social_handles, align: 1 });
  // FBR Digital Invoicing block (Pakistan): only when reported or queued.
  const fbr = fbrReceiptMeta(o);
  if (fbr) lines.push(...fbrDocLines(fbr, cols));
  // PRA (Punjab e-IMS) fiscal block: only when reported or queued.
  const pra = praReceiptMeta(o);
  if (pra) lines.push(...praDocLines(pra, cols));
  // SRB (Sindh cloud POS) fiscal block: only when reported or queued.
  const srb = srbReceiptMeta(o);
  if (srb) lines.push(...srbDocLines(srb, cols));
  // KPRA (Khyber Pakhtunkhwa RIMS) fiscal block: only when reported or queued.
  const kpra = kpraReceiptMeta(o);
  if (kpra) lines.push(...kpraDocLines(kpra, cols));
  // BRA (Balochistan) fiscal block: only when reported or queued.
  const bra = braReceiptMeta(o);
  if (bra) lines.push(...braDocLines(bra, cols));
  // Kick the drawer when this is a completed cash sale (opts.kickDrawer) or a
  // cash-on-delivery receipt (cod). Card/digital sales pass neither unless the
  // vendor explicitly enabled drawer_on_card.
  lines.push({ text: "", feed: 2, cut: true, drawer: !!(_kickDrawer || cod) });
  return { type: "receipt", width, currency: cur, lines, meta: { orderNumber: o.order_number, receiptType: "receipt", isReprint: opts.isReprint, fbr, pra, srb, kpra, bra } };
}

export function buildRiderSlip(o, profile, width, opts = {}) {
  const cols = colsFor(width);
  const t = opts.templates?.rider || {};
  const cur = profile.vendor_currency || "PKR";
  const lines = [];
  lines.push({ text: "DELIVERY SLIP", align: 1, bold: true, size: "wide" });
  lines.push({ text: `Order #${o.order_number || ""}`, align: 1, bold: true, size: "xl", feed: 1 });
  lines.push({ text: "Customer:", bold: true });
  lines.push({ text: o.customer_name || "", size: "tall", bold: true });
  if (o.customer_phone) lines.push({ text: o.customer_phone, size: "tall", bold: true });
  lines.push({ text: "-".repeat(cols) });
  lines.push({ text: "Deliver to:", bold: true });
  if (o.customer_address) for (const l of wrap(o.customer_address, cols)) lines.push({ text: l, bold: true });
  if (o.notes) lines.push({ text: `Instructions: ${o.notes}` });
  if (t.show_maps_qr !== false && o.customer_address) lines.push({ text: `[maps-qr:https://maps.google.com/?q=${encodeURIComponent(o.customer_address)}]`, align: 1 });
  lines.push({ text: "-".repeat(cols) });
  const cod = (o.payment_method || "cash") === "cash" && o.payment_status !== "paid";
  lines.push({ text: orderTypeLabel(o) });
  lines.push({ text: `Payment: ${(o.payment_method || "cash").toUpperCase()} - ${o.payment_status === "paid" ? "PAID" : "UNPAID"}` });
  if (cod) {
    lines.push({ text: "-".repeat(cols) });
    lines.push({ text: "CASH TO COLLECT", align: 1, bold: true });
    lines.push({ text: money(o.total_amount, cur), align: 1, bold: true, size: "xl", feed: 1 });
  }
  lines.push({ text: `Items: ${(o.items || []).reduce((n, i) => n + (i.quantity || 0), 0)}` });
  // Roster fallback: legacy assignments carry only delivery_rider_id —
  // resolve the name so a slip for an already-assigned order shows the rider.
  const riderName = o.delivery_rider_name
    || ((opts.riders || []).find(r => r.id === o.delivery_rider_id) || {}).name;
  if (riderName) lines.push({ text: `Rider: ${riderName}` });
  lines.push({ text: "", feed: 2, cut: true });
  return { type: "rider", width, currency: cur, lines, meta: { orderNumber: o.order_number, receiptType: "rider" } };
}

export function buildTestPage(profile, width) {
  const cols = colsFor(width);
  const lines = [
    { text: profile.vendor_store_name || "Test", align: 1, bold: true, size: "wide" },
    { text: "TEST PAGE", align: 1, bold: true },
    { text: "-".repeat(cols) },
    { text: "OrderFlow thermal print test" },
    { text: `Paper: ${width} · Columns: ${cols}` },
    { text: "Latin: Hello World" },
    { text: "اردو: السلام علیکم", rtl: true },
    { text: "1234567890" },
    { text: "-".repeat(cols) },
    { text: "If this prints, the connection works.", align: 1 },
    { text: "", feed: 2, cut: true },
  ];
  return { type: "test", width, currency: profile.vendor_currency || "PKR", lines, meta: { receiptType: "test" } };
}