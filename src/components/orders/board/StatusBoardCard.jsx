import React from 'react';
import { XCircle } from 'lucide-react';
import {
  primaryAction, canCancel, orderSourceMeta,
  elapsedMinutes, elapsedLabel, elapsedTone, isNewArrival,
} from './boardConfig';
import { orderFulfilment } from '@/lib/fulfilment';

// One compact card per order. A single primary action advances the status;
// everything else (refund, rider, print, cancel-with-reason) lives in the
// order detail dialog behind "Details". No third-party platform logos —
// the source is a small icon + text label.
export default function StatusBoardCard({
  order, currency, now, isDragging = false, recentlyMoved = false,
  onAdvance, onView, onCancel,
}) {
  const action = primaryAction(order);
  const mins = elapsedMinutes(order, now);
  const source = orderSourceMeta(order);
  const SourceIcon = source.icon;
  const placedAt = new Date(order.created_date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const itemCount = order.items?.length || 0;

  const ring = isDragging
    ? 'ring-2 ring-blue-300 shadow-lg'
    : recentlyMoved
      ? 'ring-2 ring-emerald-400'
      : isNewArrival(order, now)
        ? 'ring-2 ring-blue-400'
        : '';

  return (
    <div className={`rounded-xl border border-gray-200 bg-white p-2.5 shadow-sm ${ring}`}>
      {/* Order number · total */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-sm text-gray-900 truncate">#{order.order_number}</span>
        <span className="font-bold text-sm text-gray-900 shrink-0">
          {currency} {order.total_amount?.toFixed(2)}
        </span>
      </div>

      {/* Customer · item count */}
      <p className="text-xs text-gray-600 truncate mt-0.5">
        {order.customer_name} · {itemCount} {itemCount === 1 ? 'item' : 'items'}
      </p>

      {/* Elapsed (operative number) · time placed */}
      <div className="flex items-center justify-between mt-1.5">
        <span className={`text-xs font-bold ${elapsedTone(mins)}`}>{elapsedLabel(mins)}</span>
        <span className="text-xs text-gray-400">{placedAt}</span>
      </div>

      {/* Type · table · source badges */}
      <div className="flex items-center gap-1 flex-wrap mt-1.5">
        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-gray-100 text-gray-700">
          {orderFulfilment(order) === 'delivery' ? 'Delivery' : orderFulfilment(order) === 'pickup' ? 'Pickup' : 'Dine-in'}
        </span>
        {orderFulfilment(order) !== 'delivery' && order.table_number && (
          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">
            Table {order.table_number}
          </span>
        )}
        {order.is_scheduled && (
          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-700">Scheduled</span>
        )}
        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 inline-flex items-center gap-1">
          <SourceIcon className="w-3 h-3" />{source.label}
        </span>
      </div>

      {/* One primary action + details + reject/cancel */}
      <div className="flex items-center gap-1.5 mt-2">
        {action ? (
          <button
            onClick={() => onAdvance(order, action.next)}
            className="flex-1 text-xs font-semibold bg-blue-600 text-white py-1.5 rounded-lg hover:bg-blue-700 transition"
          >
            {action.label}
          </button>
        ) : (
          <span className="flex-1 text-xs font-semibold text-green-700 bg-green-50 py-1.5 rounded-lg text-center">
            Done
          </span>
        )}
        <button
          onClick={() => onView(order)}
          className="text-xs font-medium text-blue-600 hover:underline px-1"
        >
          Details
        </button>
        {canCancel(order) && (
          <button
            onClick={() => onCancel(order)}
            title="Reject / cancel order"
            className="px-1.5 py-1 rounded-lg text-red-600 hover:bg-red-50 transition flex items-center"
          >
            <XCircle className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}