import React from 'react';
import { CheckCircle, Printer, X } from 'lucide-react';

// The paid-sale confirmation. It renders ABOVE whatever stage the till is on,
// so the cashier can read the total / points / receipt status while the screen
// behind it has already returned to the main POS screen (logo + Dine In /
// Take Out) ready for the next customer.
export default function POSOrderCompleteModal({ order, isStandalone, receiptMessage, onPrint, onClose }) {
  if (!order) return null;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-sm w-full relative">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 text-gray-400 hover:text-gray-600"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="text-center">
          <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8 text-green-600" />
          </div>
          <h2 className="text-gray-900 font-bold text-lg">
            {order.offline ? 'Order Queued Offline' : 'Order Complete'}
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            {order.offline
              ? 'It syncs automatically when the connection returns'
              : order.order_number}
          </p>
          <div className="bg-gray-50 rounded-xl p-4 mt-4 space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Subtotal</span>
              <span className="text-gray-900">
                {order.currency} {order.subtotal.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Tax</span>
              <span className="text-gray-900">
                {order.currency} {order.tax_amount.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold pt-1 border-t border-gray-200">
              <span className="text-gray-900">
                {order.offline ? 'Provisional Total' : 'Total'}
              </span>
              <span className="text-green-600">
                {order.currency} {order.total.toFixed(2)}
              </span>
            </div>
            {Number(order.loyalty?.earned) > 0 && (
              <div className="flex justify-between text-sm text-emerald-700 pt-1 border-t border-gray-200">
                <span className="truncate pr-2">
                  Points added
                  {order.loyalty_customer_name ? ` for ${order.loyalty_customer_name}` : ''}
                </span>
                <span className="font-bold shrink-0">+{order.loyalty.earned}</span>
              </div>
            )}
          </div>
          {isStandalone && !order.offline && (
            <div className="mt-4 bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs text-gray-600 text-left">
              {receiptMessage}
            </div>
          )}
          {order.offline && (
            <div className="mt-4 bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs text-gray-600 text-left">
              {order.print_result?.ok
                ? `Provisional receipt printed on ${order.print_result.printerName}. The final total is confirmed on sync.`
                : 'No paired printer on this till — the customer receipt will print when the order syncs.'}
            </div>
          )}
          <div className="flex gap-2 mt-4">
            {order.offline ? (
              order.print_result?.ok && (
                <button
                  onClick={onPrint}
                  className="flex-1 flex items-center justify-center gap-2 bg-gray-100 text-gray-700 font-semibold py-3 rounded-xl hover:bg-gray-200 transition"
                >
                  <Printer className="w-4 h-4" />
                  Print Again
                </button>
              )
            ) : !isStandalone ? (
              <button
                onClick={onPrint}
                className="flex-1 flex items-center justify-center gap-2 bg-gray-100 text-gray-700 font-semibold py-3 rounded-xl hover:bg-gray-200 transition"
              >
                <Printer className="w-4 h-4" />
                Print Receipt
              </button>
            ) : null}
            <button
              onClick={onClose}
              className="flex-1 bg-blue-600 text-white font-semibold py-3 rounded-xl hover:bg-blue-500 transition"
            >
              New Order
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}