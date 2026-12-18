import React, { useState } from 'react';
import { XCircle } from 'lucide-react';
import {
  primaryAction, canCancel, orderSourceMeta,
  elapsedMinutes, elapsedLabel, elapsedTone, isNewArrival,
} from '@/components/orders/board/boardConfig';
import { workState } from '@/lib/paymentBadge';
import { orderFulfilment } from '@/lib/fulfilment';

// Touch-first order card for the standalone board. Same state machine as the
// dashboard card (helpers shared via boardConfig) — only the layout changes:
// every control is at least 44px tall and the primary action spans the width,
// reachable by thumb without stretching.
//
// PAYMENT GUARD: this card asks the shared workState helper — the SAME
// payment badge and workability decision as the dashboard strip and Order
// Management. A failed card charge shows the red "Payment failed" chip and
// its advance button becomes a two-step "Accept anyway": the first press
// only reveals the confirmation; the second calls onAcceptFailed, which
// acknowledges the order unpaid before it advances.
export default function StandaloneOrderCard({
  order, currency, now, onAdvance, onView, onCancel, onAcceptFailed, onFailCancel,
}) {
  const action = primaryAction(order);
  const ws = workState(order);
  const [confirmFailed, setConfirmFailed] = useState(false);
  const mins = elapsedMinutes(order, now);
  const source = orderSourceMeta(order);
  const SourceIcon = source.icon;
  const placedAt = new Date(order.created_date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const itemCount = order.items?.length || 0;
  const ring = `${isNewArrival(order, now) ? 'ring-2 ring-blue-400' : ''} ${ws.isFailed ? 'ring-1 ring-red-400' : ''}`;

  return (
    <div className={`rounded-2xl border border-gray-200 bg-white p-3 shadow-sm ${ring}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-base text-gray-900 truncate">#{order.order_number}</span>
        <span className="font-bold text-base text-gray-900 shrink-0">
          {currency} {order.total_amount?.toFixed(2)}
        </span>
      </div>

      <p className="text-sm text-gray-600 truncate mt-0.5">
        {order.customer_name} · {itemCount} {itemCount === 1 ? 'item' : 'items'}
      </p>

      <div className="flex items-center justify-between mt-1.5">
        <span className={`text-sm font-bold ${elapsedTone(mins)}`}>{elapsedLabel(mins)}</span>
        <span className="text-sm text-gray-400">{placedAt}</span>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap mt-2">
        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-gray-100 text-gray-700">
          {orderFulfilment(order) === 'delivery' ? 'Delivery' : orderFulfilment(order) === 'pickup' ? 'Pickup' : 'Dine-in'}
        </span>
        {orderFulfilment(order) !== 'delivery' && order.table_number && (
          <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-orange-100 text-orange-700">
            Table {order.table_number}
          </span>
        )}
        {order.is_scheduled && (
          <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-cyan-100 text-cyan-700">Scheduled</span>
        )}
        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 inline-flex items-center gap-1">
          <SourceIcon className="w-3.5 h-3.5" />{source.label}
        </span>
        {ws.isFailed && (
          <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-red-100 text-red-700">
            Payment failed
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 mt-3">
        {action && !ws.workable ? (
          confirmFailed ? (
            <div className="flex-1 flex gap-2">
              <button
                onClick={() => setConfirmFailed(false)}
                className="flex-1 h-12 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold text-gray-700 active:bg-gray-100"
              >
                Cancel
              </button>
              <button
                onClick={() => { setConfirmFailed(false); onAcceptFailed?.(order, action.next); }}
                className="flex-1 h-12 rounded-xl bg-red-600 text-white text-sm font-bold active:bg-red-800"
              >
                Accept anyway
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmFailed(true)}
              className="flex-1 h-12 rounded-xl bg-red-600 text-white text-sm font-bold active:bg-red-800"
            >
              {action.label} anyway
            </button>
          )
        ) : action ? (
          <button
            onClick={() => onAdvance(order, action.next)}
            className="flex-1 h-12 rounded-xl bg-blue-600 text-white text-sm font-bold active:bg-blue-800 transition"
          >
            {action.label}
          </button>
        ) : (
          <span className="flex-1 h-12 rounded-xl bg-green-50 text-green-700 text-sm font-bold flex items-center justify-center">
            Done
          </span>
        )}
        {/* One-click cancel on a failed card charge: resolves the order
            server-side (manageOrderIssue cancel, reason 'payment_failed') and
            the red card leaves the board — no confirmation dance. */}
        {ws.isFailed && onFailCancel && (
          <button
            onClick={() => onFailCancel(order)}
            className="h-12 px-4 rounded-xl border border-red-200 bg-red-50 text-sm font-bold text-red-700 active:bg-red-100"
          >
            Cancel order
          </button>
        )}
        <button
          onClick={() => onView(order)}
          className="h-12 px-4 rounded-xl border border-gray-200 bg-gray-50 text-sm font-semibold text-blue-700 active:bg-gray-100"
        >
          Details
        </button>
        {canCancel(order) && (
          <button
            onClick={() => onCancel(order)}
            aria-label="Reject / cancel order"
            className="h-12 w-12 rounded-xl border border-gray-200 bg-gray-50 text-red-600 flex items-center justify-center active:bg-red-50"
          >
            <XCircle className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}