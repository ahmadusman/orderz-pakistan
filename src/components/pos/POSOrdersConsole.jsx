import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { X, RefreshCw, Check, Ban, ChevronRight, ShoppingBag } from 'lucide-react';
import OrderRow, { NEXT_STATUS } from '@/components/ops/OrderRow';
import OrderColumn from '@/components/ops/panel/OrderColumn';
import { moneyDue } from '@/lib/opsMoney';
import { CANCEL_REASONS, REASON_LABELS } from '@/lib/orderIssues';
import { orderFulfilment } from '@/lib/fulfilment';
import POSManagerActionDialog from './POSManagerActionDialog';

// THE POS ORDERS CONSOLE — a slide-over over the till, never a navigation.
//
// It is mounted in the POS shell (mode chooser AND the ringing screen), so the
// cashier can see the live queue from anywhere without leaving the sale. The
// cart, table, order type and held state live in StandardPOSInterface and are
// untouched by this panel: it renders on top and closes back onto the exact
// same transaction.
//
// The rows and the order column are the Order Management components themselves
// (OrderRow / OrderColumn), not a second implementation — so a till and the
// dashboard show the same order the same way. Every write goes through the
// terminal-token server action, which routes to the single status writer.
export default function POSOrdersConsole({
  open, onOpenChange, terminalToken, currency, orders = [], recent = [], loading, onRefresh,
  riders = [], uberAvailable = false,
}) {
  const [filter, setFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [rejectFor, setRejectFor] = useState(null);
  const [busyId, setBusyId] = useState(null);
  // { order, action } for the manager-approval dialog (PIN-gated server-side).
  const [managerFor, setManagerFor] = useState(null);

  if (!open) return null;

  const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'new', label: 'New' },
    { id: 'working', label: 'In progress' },
    { id: 'ready', label: 'Ready' },
    { id: 'done', label: 'Done' },
  ];

  const matches = (o) => {
    if (filter === 'new') return ['pending', 'scheduled'].includes(o.status);
    if (filter === 'working') return ['confirmed', 'preparing'].includes(o.status);
    if (filter === 'ready') return ['ready', 'out_for_delivery'].includes(o.status);
    return true;
  };
  // "Done" switches the panel to the FINISHED orders — every channel, the
  // till's own counter sales included — so a cashier can look up a sale to
  // reprint, check or refund it. Every other filter reads the live queue.
  //
  // A till whose queue is empty opens on its finished orders instead of an
  // empty screen: "nothing live" must never read as "no orders at all".
  const view = filter === 'all' && orders.length === 0 && recent.length > 0 ? 'done' : filter;
  const done = view === 'done';
  const visible = done ? recent : orders.filter(matches);
  const newCount = orders.filter((o) => ['pending', 'scheduled'].includes(o.status)).length;

  const run = async (order, op, reason) => {
    setBusyId(order.id);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'order_console_action',
        terminal_token: terminalToken,
        order_id: order.id,
        op,
        reason,
      });
      if (res.data?.error) throw new Error(res.data.error);
      toast.success(
        op === 'accept' ? 'Order accepted'
          : op === 'reject' ? 'Order rejected'
            : 'Order advanced'
      );
      setRejectFor(null);
      onRefresh?.();
    } catch (e) {
      toast.error(
        e?.response?.data?.error || e?.message || 'Could not update the order'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      {/* Backdrop closes the panel; the till underneath keeps its transaction. */}
      <button
        type="button"
        aria-label="Close orders"
        onClick={() => onOpenChange(false)}
        className="flex-1"
      />
      <div className="w-full max-w-md h-full bg-[#151c27] border-l border-white/10 flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <p className="text-white font-bold text-sm">Orders</p>
              <p className="text-[11px] text-gray-400">
                {done ? `${recent.length} done` : `${orders.length} live`}
                {!done && newCount > 0 ? ` · ${newCount} new` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onRefresh?.()}
              title="Refresh"
              className="w-8 h-8 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 flex items-center justify-center"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => onOpenChange(false)}
              title="Close"
              className="w-8 h-8 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/10 shrink-0 overflow-x-auto no-scrollbar">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                view === f.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-white/5 text-gray-400 hover:text-white'
              }`}
            >
              {f.label}
              {f.id === 'new' && newCount > 0 ? ` (${newCount})` : ''}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {loading && visible.length === 0 ? (
            <div className="flex justify-center py-12">
              <div className="w-6 h-6 border-2 border-gray-700 border-t-blue-500 rounded-full animate-spin" />
            </div>
          ) : visible.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">{done ? 'No finished orders yet' : 'No live orders here'}</p>
            </div>
          ) : (
            // .vd-scope is the dashboard theme root — the Order Management
            // components render in their own design system, unchanged.
            <div className="vd-scope space-y-2">
              {visible.map((order) => {
                const next = NEXT_STATUS(order);
                const isNew = ['pending', 'scheduled'].includes(order.status);
                const busy = busyId === order.id;
                return (
                  <div key={order.id}>
                    <OrderRow
                      order={order}
                      currency={currency}
                      expanded={expandedId === order.id}
                      onToggle={() => {
                        setExpandedId(expandedId === order.id ? null : order.id);
                        setRejectFor(null);
                      }}
                      onAdvance={() => run(order, 'advance')}
                      advanceBusy={busy}
                    />

                    {expandedId === order.id && (
                      <div className="mt-2 space-y-2">
                        <OrderColumn
                          order={order}
                          currency={currency}
                          total={moneyDue(order).total}
                        />

                        {(order.customer_phone || order.notes) && (
                          <div className="vd-card p-3 text-[12px] text-vd-meta space-y-0.5">
                            {order.customer_phone && (
                              <p>
                                <span className="text-vd-text font-medium">Phone </span>
                                {order.customer_phone}
                              </p>
                            )}
                            {order.notes && (
                              <p>
                                <span className="text-vd-text font-medium">Note </span>
                                {order.notes}
                              </p>
                            )}
                          </div>
                        )}

                        {rejectFor === order.id ? (
                          <div className="vd-card p-3 space-y-2">
                            <p className="text-[12px] font-semibold text-vd-text">
                              Why is this order being rejected?
                            </p>
                            <div className="grid grid-cols-2 gap-1.5">
                              {CANCEL_REASONS.map((r) => (
                                <button
                                  key={r}
                                  disabled={busy}
                                  onClick={() => run(order, 'reject', r)}
                                  className="px-2 py-1.5 rounded-md border border-vd-border text-[11px] text-vd-body hover:bg-vd-muted disabled:opacity-40 text-left"
                                >
                                  {REASON_LABELS[r] || r}
                                </button>
                              ))}
                            </div>
                            <button
                              onClick={() => setRejectFor(null)}
                              className="text-[11px] text-vd-meta hover:text-vd-text"
                            >
                              Keep the order
                            </button>
                          </div>
                        ) : (
                          <div className="vd-card flex items-center justify-end gap-2 p-2.5">
                            <button
                              onClick={() => setRejectFor(order.id)}
                              disabled={busy}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold disabled:opacity-40"
                            >
                              <Ban className="w-3 h-3" />
                              Reject
                            </button>
                            {isNew ? (
                              <button
                                disabled={busy}
                                onClick={() => run(order, 'accept')}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-500 text-xs font-semibold disabled:opacity-40"
                              >
                                <Check className="w-3 h-3" />
                                Accept
                              </button>
                            ) : next ? (
                              <button
                                disabled={busy}
                                onClick={() => run(order, 'advance')}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-500 text-xs font-semibold disabled:opacity-40"
                              >
                                {busy ? (
                                  <div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
                                ) : (
                                  <ChevronRight className="w-3 h-3" />
                                )}
                                Advance
                              </button>
                            ) : null}
                          </div>
                        )}

                        {/* Manager actions. Each one moves money or commits a
                            courier, so it opens the approval dialog and the
                            server verifies the manager PIN — this panel never
                            decides whether a PIN is right. */}
                        <div className="vd-card p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-vd-meta mb-1.5">
                            Manager actions
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { action: 'refund', label: 'Refund' },
                              { action: 'cancel', label: 'Cancel' },
                              { action: 'issue', label: 'Issue' },
                              ...((order.issues || []).length > 0
                                ? [{ action: 'resolve_issue', label: `Resolve (${order.issues.length})` }]
                                : []),
                              ...(orderFulfilment(order) === 'delivery'
                                ? [{ action: 'dispatch', label: 'Dispatch' }]
                                : []),
                            ].map((m) => (
                              <button
                                key={m.action}
                                disabled={busy}
                                onClick={() => setManagerFor({ order, action: m.action })}
                                className="px-2.5 py-1.5 rounded-md border border-vd-border text-[11px] font-semibold text-vd-body hover:bg-vd-muted disabled:opacity-40"
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {managerFor && (
        <POSManagerActionDialog
          order={managerFor.order}
          action={managerFor.action}
          onClose={() => setManagerFor(null)}
          terminalToken={terminalToken}
          currency={currency}
          riders={riders}
          uberAvailable={uberAvailable}
          onDone={() => { setManagerFor(null); onRefresh?.(); }}
        />
      )}
    </div>
  );
}