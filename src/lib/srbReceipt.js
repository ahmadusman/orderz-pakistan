// SRB (Sindh Revenue Board cloud POS) block for printed receipts.
//
// The Sindh counterpart of src/lib/praReceipt.js, shared by every receipt
// surface so the customer receipt, the POS print and the browser print say the
// same thing:
//   reported → SRB fiscal invoice number + the QR SRB issued + the eSRB line
//   queued   → provisional invoice id + "SRB invoice pending."
//   failed / not_sent → no block at all (the receipt prints exactly as before).
//
// The QR is SRB's own: reportInvoiceToSRB stores the QRCodeLink SRB answered
// with in tax_qr_payload and this prints THAT image. A QR the customer scans
// has to resolve on SRB's side, so it is never rebuilt from the invoice number
// here.

const VERIFY_LINE = 'Verify on the eSRB app, the SRB website, or SMS the invoice number to 9697.';

// 26px ≈ 7mm at print resolution — the size the fiscal QR prints at.
export const SRB_QR_PX = 26;

// Only an http(s) URL SRB returned is printed as an image. Anything else (a raw
// payload string) is left off rather than encoded into a QR of our own.
export function srbQrUrl(value) {
  const url = String(value || '').trim();
  return /^https?:\/\//i.test(url) ? url : '';
}

export function srbReceiptMeta(order) {
  if (order?.tax_authority_used !== 'srb') return null;
  const status = order?.tax_status || 'not_sent';
  if (status === 'reported' && order.tax_invoice_number) {
    return {
      status,
      invoiceNumber: order.tax_invoice_number,
      qrUrl: srbQrUrl(order.tax_qr_payload),
    };
  }
  if (status === 'queued') {
    return { status, provisionalRef: order?.tax_response?.provisional_ref || '' };
  }
  return null;
}

// Lines appended to a ReceiptDoc. They carry `srb: true` so the HTML renderer
// swaps them for the rich block; plain ESC/POS printers print the text.
export function srbDocLines(srb, cols) {
  if (!srb) return [];
  const dash = { text: '-'.repeat(cols) };
  if (srb.status === 'reported') {
    return [
      dash,
      { text: `SRB Invoice: ${srb.invoiceNumber}`, align: 1, bold: true, srb: true },
      { text: VERIFY_LINE, align: 1, srb: true },
    ];
  }
  return [
    dash,
    { text: `SRB pending: ${srb.provisionalRef}`, align: 1, bold: true, srb: true },
    { text: 'SRB invoice pending.', align: 1, srb: true },
  ];
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// The printed block: the SRB PoS mark + the QR SRB issued beside the fiscal
// number, then the eSRB verify line.
export function srbBlockHtml(srb) {
  if (!srb) return '';
  const box = 'border-top:1px dashed #000;margin-top:6px;padding-top:5px;';
  if (srb.status === 'reported') {
    return `<div style="${box}">
      <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
        <span style="display:inline-block;background:#000;color:#fff;font-weight:700;font-size:9px;padding:2px 4px;letter-spacing:1px;">SRB PoS</span>
        ${srb.qrUrl ? `<img src="${esc(srb.qrUrl)}" alt="SRB invoice QR" style="width:${SRB_QR_PX}px;height:${SRB_QR_PX}px;display:block;" />` : ''}
        <div style="font-size:9px;line-height:1.25;text-align:left;">
          <div style="font-weight:700;">${esc(srb.invoiceNumber)}</div>
          <div>SRB e-POS Invoice</div>
        </div>
      </div>
      <div style="font-size:8px;text-align:center;margin-top:3px;">${esc(VERIFY_LINE)}</div>
    </div>`;
  }
  return `<div style="${box}font-size:9px;text-align:center;">
    <div style="font-weight:700;">Ref: ${esc(srb.provisionalRef)}</div>
    <div>SRB invoice pending.</div>
  </div>`;
}