// FBR block for printed receipts (Pakistan instance).
//
// Shared by every receipt surface so the customer receipt, the POS print and the
// kitchen invoice all say the same thing:
//   reported → invoice number + QR + "verify on Tax Asaan / SMS 9966"
//   queued   → provisional ref + "FBR invoice pending — will be confirmed shortly."
//   failed / not_sent → no block at all (the receipt prints exactly as before).

export function fbrReceiptMeta(order) {
  const status = order?.fbr_status || 'not_sent';
  if (status === 'reported' && order.fbr_invoice_number) {
    return {
      status,
      invoiceNumber: order.fbr_invoice_number,
      qrPayload: order.fbr_qr_payload || order.fbr_invoice_number,
    };
  }
  if (status === 'queued') {
    return { status, provisionalRef: order.fbr_provisional_ref || '' };
  }
  return null;
}

// ~7mm at 96dpi ≈ 26px; 2× for a crisp thermal render.
export function fbrQrUrl(payload, px = 52) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${px}x${px}&qzone=0&data=${encodeURIComponent(payload || '')}`;
}

const VERIFY_LINE = 'Verify this invoice on the Tax Asaan app or SMS the invoice number to 9966.';

// Lines appended to a ReceiptDoc. They carry `fbr: true` so the HTML renderer can
// swap them for the rich block (logo + QR); plain ESC/POS printers print the text.
export function fbrDocLines(fbr, cols) {
  if (!fbr) return [];
  const dash = { text: '-'.repeat(cols) };
  if (fbr.status === 'reported') {
    return [
      dash,
      { text: `FBR Invoice: ${fbr.invoiceNumber}`, align: 1, bold: true, fbr: true },
      { text: VERIFY_LINE, align: 1, fbr: true },
    ];
  }
  return [
    dash,
    { text: `FBR pending: ${fbr.provisionalRef}`, align: 1, bold: true, fbr: true },
    { text: 'FBR invoice pending — will be confirmed shortly.', align: 1, fbr: true },
  ];
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// The printed block: FBR mark + QR beside the invoice number, then the verify line.
export function fbrBlockHtml(fbr) {
  if (!fbr) return '';
  const box = 'border-top:1px dashed #000;margin-top:6px;padding-top:5px;';
  if (fbr.status === 'reported') {
    return `<div style="${box}">
      <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
        <span style="display:inline-block;background:#000;color:#fff;font-weight:700;font-size:9px;padding:2px 4px;letter-spacing:1px;">FBR</span>
        <img src="${esc(fbrQrUrl(fbr.qrPayload))}" alt="FBR invoice QR" style="width:26px;height:26px;display:block;" />
        <div style="font-size:9px;line-height:1.25;text-align:left;">
          <div style="font-weight:700;">${esc(fbr.invoiceNumber)}</div>
          <div>FBR Digital Invoice</div>
        </div>
      </div>
      <div style="font-size:8px;text-align:center;margin-top:3px;">${esc(VERIFY_LINE)}</div>
    </div>`;
  }
  return `<div style="${box}font-size:9px;text-align:center;">
    <div style="font-weight:700;">Ref: ${esc(fbr.provisionalRef)}</div>
    <div>FBR invoice pending — will be confirmed shortly.</div>
  </div>`;
}