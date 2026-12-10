import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { toast } from '@/lib/dialogs';
import { useQueryClient } from '@tanstack/react-query';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Users, Receipt, CheckCircle, Printer, QrCode, ChevronDown, ChevronUp, Loader2,
} from 'lucide-react';
import { statusFill, zoneOf, elapsedLabel, elapsedMinutes, elapsedTone } from '@/components/tables/floorPlanConfig';

function formatMoney(amount, currency) {
  return `${(amount || 0).toFixed(2)} ${currency}`;
}

// Tap actions for one table on the floor plan — the same actions staff use
// elsewhere: start an order (Waiter Interface), view the running check, mark
// available (the exact status update the waiter surface makes), print the
// bill, open the table QR. Nothing here changes status logic or order
// association beyond the existing update calls.
export default function FloorPlanTableDialog({
  table,
  order,
  reservation,
  user,
  currency = 'PKR',
  onClose,
  onOpenQR,
  standalone = false,
}) {
  const [showCheck, setShowCheck] = useState(false);
  const [marking, setMarking] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  if (!table) return null;

  const fill = statusFill(table.status);

  const handleStartOrder = () => {
    navigate(`${createPageUrl('WaiterInterface')}?vendor=${user.id}&table=${table.id}`);
  };

  const handleMarkAvailable = async () => {
    setMarking(true);
    try {
      // Same call the Waiter Interface status buttons make, plus the session-
      // epoch bump: freeing a table ends its outstanding QR guest sessions.
      await base44.entities.Table.update(table.id, {
        status: 'available',
        guest_session_epoch: (table.guest_session_epoch || 0) + 1,
        bill_closed_at: null,
      });
      await queryClient.invalidateQueries({ queryKey: ['floor-tables'] });
      await queryClient.invalidateQueries({ queryKey: ['tables'] });
      toast.success(`Table ${table.table_number} marked available`);
      onClose();
    } catch (e) {
      toast.error('Could not update the table status');
    }
    setMarking(false);
  };

  // Flag (or clear) the waiting-to-pay state — the amber floor-plan state.
  // Clearing returns the table to seated; marking it available directly is
  // still one tap away via Mark Available.
  const handleToggleNeedsBill = async () => {
    setMarking(true);
    try {
      const next = table.status === 'needs_bill' ? 'occupied' : 'needs_bill';
      await base44.entities.Table.update(table.id, { status: next, bill_closed_at: null });
      await queryClient.invalidateQueries({ queryKey: ['floor-tables'] });
      await queryClient.invalidateQueries({ queryKey: ['tables'] });
      toast.success(
        next === 'needs_bill'
          ? `Table ${table.table_number} is waiting to pay`
          : `Table ${table.table_number} flag cleared`
      );
      onClose();
    } catch (e) {
      toast.error('Could not update the table status');
    }
    setMarking(false);
  };

  const handlePrintBill = () => {
    if (!order) {
      toast.info('No running check on this table');
      return;
    }
    const rows = (order.items || [])
      .map((item) => `
        <tr>
          <td>${item.name || ''}${item.variation ? ` (${item.variation})` : ''}</td>
          <td style="text-align:center">${item.quantity || 1}</td>
          <td style="text-align:right">${formatMoney(item.subtotal || (item.price || 0) * (item.quantity || 1), currency)}</td>
        </tr>`)
      .join('');

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
      <html>
        <head>
          <title>Bill - Table ${table.table_number}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; }
            h1 { margin: 0; }
            h2 { margin-top: 4px; font-weight: normal; color: #555; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            td, th { padding: 6px 4px; border-bottom: 1px solid #eee; font-size: 14px; text-align: left; }
            .totals { margin-top: 16px; text-align: right; }
            .totals p { margin: 4px 0; }
            .grand { font-size: 18px; font-weight: bold; }
          </style>
        </head>
        <body>
          <h1>${user.vendor_store_name || 'OrderFlow'}</h1>
          <h2>Table ${table.table_number} · ${new Date().toLocaleString()}</h2>
          <table>
            <tr><th>Item</th><th style="text-align:center">Qty</th><th style="text-align:right">Amount</th></tr>
            ${rows}
          </table>
          <div class="totals">
            <p>Subtotal: ${formatMoney(order.subtotal, currency)}</p>
            ${order.tax_amount ? `<p>Tax: ${formatMoney(order.tax_amount, currency)}</p>` : ''}
            ${order.delivery_fee ? `<p>Service: ${formatMoney(order.delivery_fee, currency)}</p>` : ''}
            <p class="grand">Total: ${formatMoney(order.total_amount, currency)}</p>
            <p>Payment: ${(order.payment_status || 'pending').toUpperCase()}</p>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 500);
  };

  const mins = order ? elapsedMinutes(order) : 0;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Table {table.table_number}</DialogTitle>
          <DialogDescription>
            {zoneOf(table)} · {table.capacity || 4} seats
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 flex-wrap">
          <Badge className={`${fill.badge} capitalize`}>{table.status}</Badge>
          {order && table.status === 'occupied' && (
            <span className={`text-sm font-semibold ${elapsedTone(mins)}`}>
              Seated {elapsedLabel(mins)}
            </span>
          )}
          {order && (
            <span className="text-sm text-gray-500">
              Check: {formatMoney(order.total_amount, currency)}
            </span>
          )}
          {reservation && (
            <span className="text-sm text-sky-700 font-medium">
              Booked {reservation.time} · {reservation.customer_name} · {reservation.guests || 2} guests
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2">
          {!standalone && (
          <Button onClick={handleStartOrder} className="h-11">
            <Users className="w-4 h-4 mr-2" />
            Start Order
          </Button>
          )}
          <Button
            variant="outline"
            className="h-11"
            disabled={!order}
            onClick={() => setShowCheck((v) => !v)}
          >
            <Receipt className="w-4 h-4 mr-2" />
            {showCheck ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            View Check
          </Button>
          <Button
            variant="outline"
            className="h-11"
            disabled={marking || table.status === 'available'}
            onClick={handleMarkAvailable}
          >
            {marking ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-2" />}
            Mark Available
          </Button>
          <Button
            variant="outline"
            className={`h-11 ${standalone ? 'col-span-2' : ''}`}
            disabled={marking}
            onClick={handleToggleNeedsBill}
          >
            {marking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4 mr-2 text-amber-600" />}
            {table.status === 'needs_bill' ? 'Clear Bill Flag' : 'Needs Bill'}
          </Button>
          {!standalone && (
            <>
          <Button variant="outline" className="h-11" onClick={handlePrintBill}>
            <Printer className="w-4 h-4 mr-2" />
            Print Bill
          </Button>
          <Button
            variant="outline"
            className="h-11 col-span-2"
            onClick={() => { onOpenQR(table); onClose(); }}
          >
            <QrCode className="w-4 h-4 mr-2" />
            Open Table QR
          </Button>
            </>
          )}
        </div>

        {showCheck && order && (
          <div className="border rounded-lg p-3 max-h-56 overflow-y-auto text-sm">
            {(order.items || []).map((item, idx) => (
              <div key={idx} className="flex justify-between py-1 border-b last:border-0">
                <span>
                  {item.quantity || 1} × {item.name || ''}
                  {item.variation ? ` (${item.variation})` : ''}
                </span>
                <span>{formatMoney(item.subtotal || (item.price || 0) * (item.quantity || 1), currency)}</span>
              </div>
            ))}
            <div className="flex justify-between pt-2 font-semibold">
              <span>Total</span>
              <span>{formatMoney(order.total_amount, currency)}</span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}