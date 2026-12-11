import React, { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Printer } from 'lucide-react';
import { fbrReceiptMeta, fbrBlockHtml } from '@/lib/fbrReceipt';
import { praReceiptMeta, praBlockHtml } from '@/lib/praReceipt';
import { srbReceiptMeta, srbBlockHtml } from '@/lib/srbReceipt';
import { kpraReceiptMeta, kpraBlockHtml } from '@/lib/kpraReceipt';
import { braReceiptMeta, braBlockHtml } from '@/lib/braReceipt';
import { receiptTaxLabel } from '@/lib/taxAuthority';

export function printThermalReceipt(order, user, printerConfig = {}) {
  const paperWidth = printerConfig.paper_width || '80mm';
  const storeName = user.vendor_store_name || 'My Restaurant';
  const currency = user.vendor_currency || 'PKR';

  const itemsHtml = order.items.map(item => `
    <tr>
      <td style="padding: 2px 0;">${item.quantity}x ${item.name}${item.variation ? ` (${item.variation})` : ''}</td>
      <td style="text-align:right; padding: 2px 0;">${currency} ${item.subtotal.toFixed(2)}</td>
    </tr>
    ${item.notes ? `<tr><td colspan="2" style="font-size:10px; color:#555; padding-left:8px;">↳ ${item.notes}</td></tr>` : ''}
  `).join('');

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Receipt - ${order.order_number}</title>
      <style>
        @page {
          margin: 0;
          size: ${paperWidth} auto;
        }
        * { box-sizing: border-box; }
        body {
          font-family: 'Courier New', Courier, monospace;
          font-size: 12px;
          width: ${paperWidth};
          margin: 0 auto;
          padding: 8px;
          color: #000;
          background: #fff;
        }
        .center { text-align: center; }
        .bold { font-weight: bold; }
        .store-name { font-size: 16px; font-weight: bold; text-align: center; margin-bottom: 2px; }
        .divider { border-top: 1px dashed #000; margin: 6px 0; }
        table { width: 100%; border-collapse: collapse; }
        .total-row td { font-weight: bold; font-size: 13px; padding-top: 4px; }
        .footer { text-align: center; font-size: 10px; margin-top: 8px; }
        @media print {
          body { width: ${paperWidth}; }
        }
      </style>
    </head>
    <body>
      <div class="store-name">${storeName}</div>
      ${user.vendor_phone ? `<div class="center">${user.vendor_phone}</div>` : ''}
      ${user.vendor_location?.address ? `<div class="center" style="font-size:10px;">${user.vendor_location.address}</div>` : ''}
      ${user.tax_id ? `<div class="center" style="font-size:10px;">${user.tax_id_label || 'Tax ID'}: ${user.tax_id}</div>` : ''}
      <div class="divider"></div>
      <div>Order: <span class="bold">#${order.order_number}</span></div>
      <div>Date: ${new Date(order.created_date || Date.now()).toLocaleString()}</div>
      <div>Customer: ${order.customer_name || 'Walk-in'}</div>
      ${order.table_number ? `<div>Table: ${order.table_number}</div>` : ''}
      ${order.is_scheduled && order.scheduled_for ? `<div class="bold" style="margin-top:2px;">⏰ Scheduled: ${new Date(order.scheduled_for).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })}</div>` : ''}
      <div class="divider"></div>
      <table>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>
      <div class="divider"></div>
      <table>
        <tbody>
          <tr>
            <td>Subtotal</td>
            <td style="text-align:right;">${currency} ${(order.subtotal || 0).toFixed(2)}</td>
          </tr>
          ${order.tax_amount > 0 ? `
          <tr>
            <td>${receiptTaxLabel(order, user)}</td>
            <td style="text-align:right;">${currency} ${order.tax_amount.toFixed(2)}</td>
          </tr>` : ''}
          ${order.discount_amount > 0 ? `
          <tr>
            <td>Discount</td>
            <td style="text-align:right;">- ${currency} ${order.discount_amount.toFixed(2)}</td>
          </tr>` : ''}
          <tr class="total-row">
            <td>TOTAL</td>
            <td style="text-align:right;">${currency} ${order.total_amount.toFixed(2)}</td>
          </tr>
          <tr>
            <td>Payment</td>
            <td style="text-align:right; text-transform: capitalize;">${order.payment_method || 'Cash'}</td>
          </tr>
        </tbody>
      </table>
      <div class="divider"></div>
      <div class="footer">
        ${printerConfig.receipt_footer || 'Thank you for your visit!'}
        <br/>
      </div>
      ${fbrBlockHtml(fbrReceiptMeta(order))}
      ${praBlockHtml(praReceiptMeta(order))}
      ${srbBlockHtml(srbReceiptMeta(order))}
      ${kpraBlockHtml(kpraReceiptMeta(order))}
      ${braBlockHtml(braReceiptMeta(order))}
    </body>
    </html>
  `;

  const printWindow = window.open('', '_blank', 'width=400,height=600');
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(() => {
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  }, 300);
}

export default function ThermalReceiptButton({ order, user, printerConfig, className }) {
  return (
    <Button
      variant="outline"
      className={className}
      onClick={() => printThermalReceipt(order, user, printerConfig)}
    >
      <Printer className="w-4 h-4 mr-2" />
      Print Receipt
    </Button>
  );
}