// KPRA (Khyber Pakhtunkhwa RIMS) block for printed receipts.
//
// The KP counterpart of src/lib/praReceipt.js, shared by every receipt surface so
// the customer receipt, the POS print and the browser print say the same thing:
//   reported → KPRA transaction id + the verification QR + "Verify this invoice with KPRA."
//   queued   → provisional ref + "KPRA invoice pending."
//   failed / not_sent → no block at all (the receipt prints exactly as before).
//
// reportInvoiceToKPRA stores KPRA's transaction_id in tax_invoice_number and the
// verification URL (https://kpra.gov.pk/api/?pos_id=…&invoice_no=…) in
// tax_qr_payload, so the QR here encodes THAT url — scanning it opens KPRA's own
// verification page.

import { fbrQrUrl } from '@/lib/fbrReceipt';

export function kpraReceiptMeta(order) {
  if (order?.tax_authority_used !== 'kpra') return null;
  const status = order?.tax_status || 'not_sent';
  if (status === 'reported' && order.tax_invoice_number) {
    return {
      status,
      invoiceNumber: order.tax_invoice_number,
      qrUrl: order.tax_qr_payload || '',
    };
  }
  if (status === 'queued') {
    return { status, provisionalRef: order?.tax_response?.provisional_ref || '' };
  }
  return null;
}

// Same QR service and ~7mm size as the FBR / PRA blocks.
export function kpraQrUrl(url, px = 52) {
  return fbrQrUrl(url, px);
}

const VERIFY_LINE = 'Verify this invoice with KPRA.';

// Lines appended to a ReceiptDoc. They carry `kpra: true` so the HTML renderer
// swaps them for the rich block; plain ESC/POS printers print the text.
export function kpraDocLines(kpra, cols) {
  if (!kpra) return [];
  const dash = { text: '-'.repeat(cols) };
  if (kpra.status === 'reported') {
    return [
      dash,
      { text: `KPRA Invoice: ${kpra.invoiceNumber}`, align: 1, bold: true, kpra: true },
      { text: VERIFY_LINE, align: 1, kpra: true },
    ];
  }
  return [
    dash,
    { text: `KPRA pending: ${kpra.provisionalRef}`, align: 1, bold: true, kpra: true },
    { text: 'KPRA invoice pending.', align: 1, kpra: true },
  ];
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// The printed block: KPRA mark + verification QR beside the transaction id, then
// the verify line.
export function kpraBlockHtml(kpra) {
  if (!kpra) return '';
  const box = 'border-top:1px dashed #000;margin-top:6px;padding-top:5px;';
  if (kpra.status === 'reported') {
    return `<div style="${box}">
      <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
        <span style="display:inline-block;background:#000;color:#fff;font-weight:700;font-size:9px;padding:2px 4px;letter-spacing:1px;">KPRA</span>
        ${kpra.qrUrl ? `<img src="${esc(kpraQrUrl(kpra.qrUrl))}" alt="KPRA invoice QR" style="width:26px;height:26px;display:block;" />` : ''}
        <div style="font-size:9px;line-height:1.25;text-align:left;">
          <div style="font-weight:700;">${esc(kpra.invoiceNumber)}</div>
          <div>KPRA RIMS Invoice</div>
        </div>
      </div>
      <div style="font-size:8px;text-align:center;margin-top:3px;">${esc(VERIFY_LINE)}</div>
    </div>`;
  }
  return `<div style="${box}font-size:9px;text-align:center;">
    <div style="font-weight:700;">Ref: ${esc(kpra.provisionalRef)}</div>
    <div>KPRA invoice pending.</div>
  </div>`;
}