// BRA (Balochistan Revenue Authority) block for printed receipts.
//
// The Balochistan counterpart of src/lib/praReceipt.js, shared by every receipt
// surface so the customer receipt, the POS print and the browser print say the
// same thing:
//   reported → BRA fiscal invoice number + the QR + "Verify this invoice with BRA."
//   queued   → provisional ref + "BRA invoice pending."
//   failed / not_sent → no block at all (the receipt prints exactly as before).
//
// reportInvoiceToBRA stores BRA's invoice number in tax_invoice_number and the
// pipe-delimited fiscal payload (BRA|POSID|USIN|INVOICE|TOTAL|DATETIME) in
// tax_qr_payload, so the QR here encodes THAT payload — the same string BRA
// answers with, never one rebuilt from our own numbers.

import { fbrQrUrl } from '@/lib/fbrReceipt';

const VERIFY_LINE = 'Verify this invoice with BRA.';

export function braReceiptMeta(order) {
  if (order?.tax_authority_used !== 'bra') return null;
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

// Same QR service and ~7mm size as the FBR / PRA blocks.
export function braQrUrl(payload, px = 52) {
  return fbrQrUrl(payload, px);
}

// Lines appended to a ReceiptDoc. They carry `bra: true` so the HTML renderer
// swaps them for the rich block; plain ESC/POS printers print the text.
export function braDocLines(bra, cols) {
  if (!bra) return [];
  const dash = { text: '-'.repeat(cols) };
  if (bra.status === 'reported') {
    return [
      dash,
      { text: `BRA Invoice: ${bra.invoiceNumber}`, align: 1, bold: true, bra: true },
      { text: VERIFY_LINE, align: 1, bra: true },
    ];
  }
  return [
    dash,
    { text: `BRA pending: ${bra.provisionalRef}`, align: 1, bold: true, bra: true },
    { text: 'BRA invoice pending.', align: 1, bra: true },
  ];
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// The printed block: BRA mark + fiscal QR beside the invoice number, then the
// verify line.
export function braBlockHtml(bra) {
  if (!bra) return '';
  const box = 'border-top:1px dashed #000;margin-top:6px;padding-top:5px;';
  if (bra.status === 'reported') {
    return `<div style="${box}">
      <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
        <span style="display:inline-block;background:#000;color:#fff;font-weight:700;font-size:9px;padding:2px 4px;letter-spacing:1px;">BRA</span>
        ${bra.qrPayload ? `<img src="${esc(braQrUrl(bra.qrPayload))}" alt="BRA invoice QR" style="width:26px;height:26px;display:block;" />` : ''}
        <div style="font-size:9px;line-height:1.25;text-align:left;">
          <div style="font-weight:700;">${esc(bra.invoiceNumber)}</div>
          <div>BRA Fiscal Invoice</div>
        </div>
      </div>
      <div style="font-size:8px;text-align:center;margin-top:3px;">${esc(VERIFY_LINE)}</div>
    </div>`;
  }
  return `<div style="${box}font-size:9px;text-align:center;">
    <div style="font-weight:700;">Ref: ${esc(bra.provisionalRef)}</div>
    <div>BRA invoice pending.</div>
  </div>`;
}