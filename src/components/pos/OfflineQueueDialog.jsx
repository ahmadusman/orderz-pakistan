import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  RotateCcw,
  Check,
  CheckCircle2,
  History,
} from 'lucide-react';

// Needs Attention list for offline-queued orders.
//
// A sync-rejected order is food that was cooked and money that was taken —
// it never auto-voids. Every rejected/flagged order stays here, shows what
// was ordered and what the server objected to, and is closed only by a human
// decision: retry, or mark resolved with a note (kept locally for audit).

function RecordCard({ rec, currency, onRetry, onResolve }) {
  const [resolving, setResolving] = useState(false);
  const [note, setNote] = useState('');

  const isFlagged = rec.status === 'flagged';
  const itemsText = (rec.order_data?.items || [])
    .map((it) => `${it.quantity}× ${it.name}`)
    .join(', ');

  const confirmResolve = () => {
    onResolve(rec.id, note.trim());
    setResolving(false);
  };

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        isFlagged ? 'border-amber-300 bg-amber-50' : 'border-red-300 bg-red-50'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[10px] font-bold tracking-wide px-2 py-1 rounded ${
            isFlagged ? 'bg-amber-200 text-amber-900' : 'bg-red-200 text-red-900'
          }`}
        >
          {isFlagged ? 'PRICE DIFFERENCE' : 'REJECTED ON SYNC'}
        </span>
        <span className="text-[10px] text-gray-500">
          {new Date(rec.queued_at).toLocaleString()}
        </span>
      </div>

      <div>
        <p className="text-sm font-semibold text-gray-900">{itemsText || 'No items'}</p>
        <p className="text-xs text-gray-600 mt-0.5">
          Queued offline total:{' '}
          <span className="font-semibold">
            {rec.currency || currency}{' '}
            {(rec.provisional_total || 0).toFixed(2)}
          </span>
          {rec.order_data?.payment_method && (
            <span className="capitalize"> · {rec.order_data.payment_method}</span>
          )}
        </p>
      </div>

      {isFlagged ? (
        <p className="text-xs text-amber-900">
          The server priced this order at{' '}
          <span className="font-bold">
            {rec.currency || currency} {(rec.server_total || 0).toFixed(2)}
          </span>
          {rec.server_order_number ? ` (order ${rec.server_order_number})` : ''} — the offline
          menu price was stale or a discount applied. The order stands at the server price.
        </p>
      ) : (
        <p className="text-xs text-red-800">
          <AlertTriangle className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
          {rec.reject_reason || 'The server rejected this order.'}
        </p>
      )}

      {!resolving ? (
        <div className="flex gap-2">
          {!isFlagged && (
            <button
              onClick={() => onRetry(rec.id)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry sync
            </button>
          )}
          <button
            onClick={() => setResolving(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 text-gray-700 text-xs font-semibold hover:bg-white transition"
          >
            <Check className="w-3.5 h-3.5" />
            {isFlagged ? 'Acknowledge' : 'Mark resolved'}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder={
              isFlagged
                ? 'Optional note (e.g. price change explained)'
                : 'Required: what happened to the food / money taken?'
            }
            className="w-full text-xs rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 outline-none"
          />
          <div className="flex gap-2">
            <button
              onClick={() => setResolving(false)}
              className="px-3 py-2 rounded-lg border border-gray-300 text-gray-600 text-xs font-medium hover:bg-white"
            >
              Cancel
            </button>
            <button
              onClick={confirmResolve}
              disabled={!isFlagged && !note.trim()}
              className="px-3 py-2 rounded-lg bg-gray-900 text-white text-xs font-semibold hover:bg-gray-800 disabled:opacity-40"
            >
              Confirm
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OfflineQueueDialog({
  queue,
  currency,
  onRetry,
  onResolve,
  onClose,
}) {
  const attention = queue.filter((r) => r.status === 'rejected' || r.status === 'flagged');
  const resolved = queue.filter((r) => r.status === 'resolved');
  const waiting = queue.filter((r) => r.status === 'queued' || r.status === 'retrying');

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-gray-200 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-gray-200 shrink-0">
          <div>
            <p className="font-bold text-gray-900 text-base">Offline Orders</p>
            <p className="text-gray-500 text-xs mt-0.5">
              {attention.length > 0
                ? `${attention.length} order${attention.length > 1 ? 's' : ''} need a decision`
                : 'Queued offline sales sync automatically'}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-3">
          {attention.length === 0 && waiting.length === 0 && resolved.length === 0 && (
            <p className="text-sm text-gray-500 text-center py-8">
              No offline orders on this till.
            </p>
          )}

          {waiting.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
              <p className="text-xs font-semibold text-gray-700">
                Waiting to sync: {waiting.length}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                These queue on the till and are priced by the server when the connection returns.
              </p>
            </div>
          )}

          {attention.map((rec) => (
            <RecordCard
              key={rec.id}
              rec={rec}
              currency={currency}
              onRetry={onRetry}
              onResolve={onResolve}
            />
          ))}

          {resolved.length > 0 && (
            <details className="rounded-xl border border-gray-200">
              <summary className="flex items-center gap-1.5 p-3 text-xs font-semibold text-gray-600 cursor-pointer">
                <History className="w-3.5 h-3.5" />
                Resolved ({resolved.length})
              </summary>
              <div className="p-3 pt-0 space-y-2">
                {resolved.map((rec) => (
                  <div key={rec.id} className="text-[11px] text-gray-500 border-t border-gray-100 pt-2">
                    <span className="inline-flex items-center gap-1 font-medium text-gray-700">
                      <CheckCircle2 className="w-3 h-3 text-green-600" />
                      {new Date(rec.queued_at).toLocaleString()} ·{' '}
                      {rec.currency || currency} {(rec.provisional_total || 0).toFixed(2)}
                      {rec.resolution_note ? ` — ${rec.resolution_note}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}