// Client thermal-print library: renders ReceiptDoc to 80/58mm HTML and prints
// via the browser, plus queue operations against the thermalPrint backend.
// Layout builders live in base44/shared (single source of truth shared with
// the backend function).
import { base44 } from "@/api/base44Client";
import {
  buildKitchenTicket, buildCustomerReceipt, buildRiderSlip, buildTestPage,
} from "@/lib/receiptLayout";
import { fbrBlockHtml } from "@/lib/fbrReceipt";
import { praBlockHtml } from "@/lib/praReceipt";
import { srbBlockHtml } from "@/lib/srbReceipt";
import { kpraBlockHtml } from "@/lib/kpraReceipt";
import { braBlockHtml } from "@/lib/braReceipt";

export { buildKitchenTicket, buildCustomerReceipt, buildRiderSlip, buildTestPage };

const SIZE_CLASS = { normal: "", tall: "sz-tall", wide: "sz-wide", xl: "sz-xl" };

function escapeHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}

// Render a ReceiptDoc to a full HTML document string for an 80mm or 58mm roll.
export function renderReceiptHTML(doc, profile = {}) {
  const width = doc.width || "80mm";
  // FBR / PRA / SRB block lines are dropped here and rendered as rich blocks below.
  const linesHtml = (doc.lines || []).filter((ln) => !ln.fbr && !ln.pra && !ln.srb).map((ln) => {
    let text = ln.text || "";
    let inner = escapeHtml(text);
    // Placeholders → rich bits
    if (text === "[logo]" && profile.vendor_logo_url) {
      inner = `<img src="${escapeHtml(profile.vendor_logo_url)}" style="max-height:48px;max-width:60%;object-fit:contain" />`;
    } else if (text === "[review-qr]") {
      inner = `<div>Leave us a review ⭐</div><div style="font-size:10px">${escapeHtml((profile.vendor_store_name || "") + " on OrderFlow")}</div>`;
    } else if (text.startsWith("[maps-qr:")) {
      const url = text.slice("[maps-qr:".length, -1);
      inner = `<div style="font-size:10px">📍 ${escapeHtml(url)}</div>`;
    }
    const cls = [
      ln.align === 1 ? "c" : ln.align === 2 ? "r" : "",
      ln.bold ? "b" : "",
      SIZE_CLASS[ln.size || "normal"] || "",
      ln.rtl ? "rtl" : "",
    ].join(" ").trim();
    return `<div class="${cls}">${inner}</div>`;
  }).join("");

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${escapeHtml(doc.meta?.orderNumber || "Receipt")}</title>
  <style>
    @page { margin: 0; size: ${width} auto; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; }
    body { font-family: 'Courier New', Courier, monospace; font-size: 12px; color: #000; width: ${width}; margin: 0 auto; padding: 6px 4px; }
    .c { text-align: center; } .r { text-align: right; } .b { font-weight: 700; }
    .sz-tall { font-size: 16px; } .sz-wide { font-size: 14px; letter-spacing: 1px; } .sz-xl { font-size: 22px; }
    .rtl { direction: rtl; text-align: right; }
    img { display: block; margin: 0 auto; }
    @media print { body { width: ${width}; } }
  </style></head><body>${linesHtml}${fbrBlockHtml(doc.meta?.fbr)}${praBlockHtml(doc.meta?.pra)}${srbBlockHtml(doc.meta?.srb)}${kpraBlockHtml(doc.meta?.kpra)}${braBlockHtml(doc.meta?.bra)}</body></html>`;
}

// Open a print window for a rendered doc. Returns true if the window opened.
export function printDoc(doc, profile = {}) {
  const html = renderReceiptHTML(doc, profile);
  const width = doc.width === "58mm" ? 240 : 320;
  const w = window.open("", "_blank", `width=${width},height=600`);
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  w.focus();
  // Give the DOM a tick to lay out before the print dialog.
  setTimeout(() => {
    try { w.print(); } catch {}
    try { w.onafterprint = () => w.close(); } catch {}
    setTimeout(() => { try { w.close(); } catch {} }, 60000);
  }, 250);
  return true;
}

// Build + print a test page.
export async function printTestPage(profile, width = "80mm") {
  const doc = buildTestPage(profile || {}, width);
  return printDoc(doc, profile);
}

// Print a receipt right now from the browser and record a manual job as succeeded.
export async function printNow({ order, profile, receiptType, printer, isReprint = false, isChanged = false, templates, riders }) {
  const width = (printer && printer.paper_width) || (profile && profile.design_config && profile.design_config.paper_width) || "80mm";
  let doc;
  if (receiptType === "kitchen") doc = buildKitchenTicket(order, profile || {}, width, { isReprint, isChanged, templates });
  else if (receiptType === "receipt") doc = buildCustomerReceipt(order, profile || {}, width, { isReprint, templates, taxId: (profile && profile.vendor_tax && profile.vendor_tax.name) || "" });
  else doc = buildRiderSlip(order, profile || {}, width, { templates, riders });

  const opened = printDoc(doc, profile || {});
  // Record a manual job so the queue reflects what was printed.
  try {
    await base44.entities.PrintJob.create({
      vendor_id: order.vendor_id,
      order_id: order.id,
      order_number: order.order_number,
      printer_id: printer ? printer.id : null,
      printer_name: printer ? printer.name : "Browser",
      printer_connection: printer ? printer.connection : "browser",
      receipt_type: receiptType,
      status: opened ? "succeeded" : "failed",
      attempts: 1,
      completed_at: opened ? new Date().toISOString() : null,
      last_error: opened ? "" : "Browser print window was blocked",
      layout: doc,
      is_reprint: !!isReprint,
      is_changed: !!isChanged,
      triggered_by: "manual",
    });
  } catch {}
  return opened;
}

// ── Queue operations ──
export async function enqueueForOrder(orderId, { event, receiptTypes, triggeredBy = "auto", isReprint = false, isChanged = false } = {}) {
  const res = await base44.functions.invoke("thermalPrint", { action: "enqueue", order_id: orderId, event, receipt_types: receiptTypes, triggered_by: triggeredBy, is_reprint: isReprint, is_changed: isChanged });
  return res.data;
}
export async function retryJob(jobId) {
  const res = await base44.functions.invoke("thermalPrint", { action: "retry", job_id: jobId });
  return res.data;
}
export async function markJobSucceeded(jobId) {
  const res = await base44.functions.invoke("thermalPrint", { action: "markSucceeded", job_id: jobId });
  return res.data;
}
export async function clearJobs(status) {
  const res = await base44.functions.invoke("thermalPrint", { action: "clear", status });
  return res.data;
}
export async function testConnection(ip, port) {
  const res = await base44.functions.invoke("thermalPrint", { action: "testConnection", ip, port: port || 9100 });
  return res.data;
}
export async function heartbeatPrinter(printerId) {
  const res = await base44.functions.invoke("thermalPrint", { action: "heartbeat", printer_id: printerId });
  return res.data;
}

// Kick a cash drawer with no print (test / no-sale / day-end). Returns
// { sent, note, error? }. `sent` means the command was queued — never treat it
// as "drawer opened"; most hardware gives no confirmation.
export async function kickDrawer(printerId, trigger = 'manual', reason = '') {
  const res = await base44.functions.invoke("thermalPrint", { action: "kickDrawer", printer_id: printerId, trigger, reason });
  return res.data;
}

// Enqueue print + drawer-kick for a completed payment. `paymentMethod` is the
// order's payment method; `hasCash` flags a split payment that included cash.
export async function enqueuePaymentCompletion(orderId, { paymentMethod, hasCash, triggeredBy = 'auto' } = {}) {
  const res = await base44.functions.invoke("thermalPrint", { action: "enqueue", order_id: orderId, event: 'payment_completed', payment_method: paymentMethod, has_cash: hasCash, triggered_by: triggeredBy });
  return res.data;
}

// Auto-select a cash-drawer printer and kick for a trigger not tied to a
// specific printer (cash_refund, day_end, nosale). Respects permissions + audit.
export async function kickAutoDrawer(trigger = 'manual', reason = '', orderId = null) {
  const res = await base44.functions.invoke("thermalPrint", { action: "kickAuto", trigger, reason, order_id: orderId });
  return res.data;
}