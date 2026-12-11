// PRA (Punjab e-IMS) block for printed receipts.
//
// The Punjab counterpart of src/lib/fbrReceipt.js, shared by every receipt
// surface so the customer receipt, the POS print and the browser receipt say the
// same thing:
//   reported → PRA fiscal invoice number + QR + "Verify this invoice with PRA."
//   queued   → provisional USIN + "PRA invoice pending — will be confirmed shortly."
//   failed / not_sent → no block at all (the receipt prints exactly as before).
//
// PRA has no fbr_* fields on the order: its record IS the generic tax_* set
// written by reportInvoiceToPRA / reportInvoiceToTaxAuthority.

import { fbrQrUrl } from '@/lib/fbrReceipt';

export function praReceiptMeta(order) {
  if (order?.tax_authority_used !== 'pra') return null;
  const status = order?.tax_status || 'not_sent';
  if (status === 'reported' && order.tax_invoice_number) {
    return {
      status,
      invoiceNumber: order.tax_invoice_number,
      qrPayload: order.tax_qr_payload || order.tax_invoice_number,
    };
  }
  if (status === 'queued') {
    return { status, provisionalRef: order?.tax_response?.provisional_ref || '' };
  }
  return null;
}

// Same QR service and ~7mm size as the FBR block.
export function praQrUrl(payload, px = 52) {
  return fbrQrUrl(payload, px);
}

const VERIFY_LINE = 'Verify this invoice with PRA.';

// Lines appended to a ReceiptDoc. They carry `pra: true` so the HTML renderer
// can swap them for the rich block; plain ESC/POS printers print the text.
export function praDocLines(pra, cols) {
  if (!pra) return [];
  const dash = { text: '-'.repeat(cols) };
  if (pra.status === 'reported') {
    return [
      dash,
      { text: `PRA Invoice: ${pra.invoiceNumber}`, align: 1, bold: true, pra: true },
      { text: VERIFY_LINE, align: 1, pra: true },
    ];
  }
  return [
    dash,
    { text: `PRA pending: ${pra.provisionalRef}`, align: 1, bold: true, pra: true },
    { text: 'PRA invoice pending — will be confirmed shortly.', align: 1, pra: true },
  ];
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// The printed block: PRA mark + QR beside the fiscal number, then the verify line.
export function praBlockHtml(pra) {
  if (!pra) return '';
  const box = 'border-top:1px dashed #000;margin-top:6px;padding-top:5px;';
  if (pra.status === 'reported') {
    return `<div style="${box}">
      <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
        <span style="display:inline-block;background:#000;color:#fff;font-weight:700;font-size:9px;padding:2px 4px;letter-spacing:1px;">PRA</span>
        <img src="${esc(praQrUrl(pra.qrPayload))}" alt="PRA invoice QR" style="width:26px;height:26px;display:block;" />
        <div style="font-size:9px;line-height:1.25;text-align:left;">
          <div style="font-weight:700;">${esc(pra.invoiceNumber)}</div>
          <div>PRA e-IMS Invoice</div>
        </div>
      </div>
      <div style="font-size:8px;text-align:center;margin-top:3px;">${esc(VERIFY_LINE)}</div>
    </div>`;
  }
  return `<div style="${box}font-size:9px;text-align:center;">
    <div style="font-weight:700;">Ref: ${esc(pra.provisionalRef)}</div>
    <div>PRA invoice pending — will be confirmed shortly.</div>
  </div>`;
}