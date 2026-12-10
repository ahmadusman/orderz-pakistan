import React from 'react';
import { AlertTriangle } from 'lucide-react';

// The CUSTOMER's end of the failed-payment loop, rendered on their order
// history card when the card charge was declined. The failure is stated
// plainly — never a confirmation — and one press of "Cancel this order"
// resolves the order server-side (updateOrderStatus 'customer_cancel'), so
// the red card leaves the vendor's board without staff touching anything.
export default function CustomerFailedPaymentPanel({ order, onCancel, cancelling }) {
  return (
    <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3">
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-red-800">Payment failed</p>
          <p className="text-sm text-red-700 mt-0.5">
            Your card was declined for #{order?.order_number} and no money was
            taken. You can cancel this order, or place it again from the menu.
          </p>
          <button
            onClick={onCancel}
            disabled={cancelling}
            className="mt-2 h-10 px-4 rounded-lg bg-red-600 text-white text-sm font-bold disabled:opacity-60"
          >
            {cancelling ? 'Cancelling…' : 'Cancel this order'}
          </button>
        </div>
      </div>
    </div>
  );
}