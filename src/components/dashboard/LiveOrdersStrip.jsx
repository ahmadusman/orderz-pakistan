import React, { useState, useEffect } from 'react';
import { Bell, BellOff, ChevronRight, MoreHorizontal } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { OrdersStripSkeleton } from './Skeleton';
import { workState } from '@/lib/paymentBadge';

const ACTIVE_STATES = ['pending', 'confirmed', 'preparing', 'ready'];

// Status actions route through the canonical updateOrderStatus function — the
// server rider gate applies; no direct Order.status writes from this surface.
const ACTIONS = {
  pending: { label: 'Accept', next: 'confirmed' },
  confirmed: { label: 'Preparing', next: 'preparing' },
  preparing: { label: 'Ready', next: 'ready' },
  ready: { label: 'Collected', next: 'delivered' },
};

// Time-based escalation thresholds (minutes). Defaults suit a typical kitchen;
// per-vendor configurability is deferred to a later pass.
const WARN_MIN = 10;
const DANGER_MIN = 20;

function elapsed(mins) {
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60), rem = mins % 60;
  return rem ? `${h}h ${rem}m` : `${h}h`;
}

// Tab filters (All / New / Preparing / Ready) — presentation only; the
// underlying list and status flow are unchanged.
const TABS = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'new', label: 'New', match: (o) => o.status === 'pending' || o.status === 'confirmed' },
  { id: 'preparing', label: 'Preparing', match: (o) => o.status === 'preparing' },
  { id: 'ready', label: 'Ready', match: (o) => o.status === 'ready' },
];

// Status chips: New = info tokens · Preparing = warn tokens · Ready = accentSoft.
const STATUS_CHIP = {
  pending: { label: 'New', cls: 'bg-vd-infoChip text-vd-infoChipText' },
  confirmed: { label: 'New', cls: 'bg-vd-infoChip text-vd-infoChipText' },
  preparing: { label: 'Preparing', cls: 'bg-vd-warnChip text-vd-warnChipText' },
  ready: { label: 'Ready', cls: 'bg-vd-accentSoft text-vd-accentText' },
};

// Live orders card (operate band, left column). All logic from the previous
// strip survives: status transitions (ACTIONS), the new-order acknowledge
// control and ring highlight, the cancel path (in the row's overflow menu),
// and the disconnected / reconnecting states (the live chip's dot). The
// "Updated Ns ago" ticker + manual refresh moved to the page header row.
export default function LiveOrdersStrip({
  orders, isLoading, currency, onStatusChange, onOpenOrder,
  status, lastUpdated, isFetching, onRefresh, isNewOrder, onAcknowledge, newCount,
  onCancelOrder, onAcceptFailed, onFailCancel,
}) {
  const [tabId, setTabId] = useState('all');
  const [confirmFailedId, setConfirmFailedId] = useState(null);
  const [, setTick] = useState(0);
  useEffect(() => { const i = setInterval(() => setTick((t) => t + 1), 30000); return () => clearInterval(i); }, []);

  if (isLoading) return <OrdersStripSkeleton />;

  const active = (orders || [])
    .filter((o) => ACTIVE_STATES.includes(o.status))
    .sort((a, b) => new Date(a.created_date) - new Date(b.created_date)); // oldest first

  // Live chip: accent pulse when connected, warn while reconnecting, danger
  // when disconnected.
  const chip =
    status === 'degraded' ? { dot: 'bg-vd-warnChipText', label: 'Reconnecting…', pulse: 'animate-pulse' }
    : status === 'disconnected' ? { dot: 'bg-vd-dangerChipText', label: 'Offline', pulse: '' }
    : { dot: 'bg-vd-accent', label: 'Real time', pulse: 'animate-pulse' };

  const tab = TABS.find((t) => t.id === tabId) || TABS[0];
  const shown = active.filter(tab.match);

  return (
    <div className="vd-card overflow-hidden">
      {/* Header: title · live chip · acknowledge · spacer · board link */}
      <div className="flex flex-wrap items-center gap-3.5 px-5 pt-4">
        <h2 className="vd-h2">Live orders</h2>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-vd-meta">
          <span className={`h-1.5 w-1.5 rounded-full ${chip.dot} ${chip.pulse}`} />
          {chip.label}
        </span>
        {newCount > 0 && (
          <button
            type="button"
            onClick={onAcknowledge}
            className="inline-flex items-center gap-1.5 rounded-vd-pill bg-vd-accent px-2.5 py-1 text-xs font-semibold text-white animate-pulse hover:opacity-90"
          >
            <BellOff className="h-3 w-3" />
            Acknowledge {newCount} new
          </button>
        )}
        <div className="flex-1" />
        <button
          type="button"
          onClick={onOpenOrder}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-vd-accent hover:underline"
        >
          Open orders board <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tab row — active tab's 2px accent border sits on the rule (-1px) */}
      <div className="mt-3 flex gap-4 overflow-x-auto border-b border-vd-divider px-5 no-scrollbar">
        {TABS.map((t) => {
          const count = active.filter(t.match).length;
          const isActive = t.id === tabId;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTabId(t.id)}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 pb-2.5 pt-1 text-[13px] transition ${
                isActive
                  ? 'border-vd-accent font-semibold text-vd-text'
                  : 'border-transparent font-medium text-vd-meta hover:text-vd-body'
              }`}
            >
              {t.label}
              <span
                className={`ml-1.5 rounded-vd-pill px-1.5 py-0.5 text-[11px] font-semibold ${
                  isActive ? 'bg-vd-text text-white' : 'bg-vd-muted text-vd-body'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        active.length === 0 ? (
          // Empty state — what most vendors see for most of the day.
          <div className="flex flex-col items-center gap-3.5 px-10 py-10 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-vd-muted">
              <Bell className="h-5 w-5 text-vd-meta" />
            </span>
            <p className="text-[15px] font-semibold text-vd-text">No active orders</p>
            <p className="max-w-[360px] text-[13px] text-vd-meta">
              New orders land here instantly with a sound alert. Accept, advance or cancel them without leaving Home.
            </p>
          </div>
        ) : (
          <p className="px-5 py-8 text-center text-[13px] text-vd-meta">
            No {tab.label.toLowerCase()} orders right now
          </p>
        )
      ) : (
        <div>
          {shown.map((order) => {
            const mins = Math.floor((Date.now() - new Date(order.created_date).getTime()) / 60000);
            const level = mins >= DANGER_MIN ? 'danger' : mins >= WARN_MIN ? 'warn' : 'ok';
            const elapsedCls =
              level === 'danger' ? 'text-vd-dangerChipText'
              : level === 'warn' ? 'text-vd-warnChipText'
              : 'text-vd-body';
            const chipInfo = STATUS_CHIP[order.status] || STATUS_CHIP.pending;
            const pay = workState(order);
            const action = ACTIONS[order.status];
            const filled = order.status === 'pending' || order.status === 'confirmed';
            const summary = (order.items || []).map((i) => `${i.quantity}× ${i.name}`).join(', ');
            const highlight = isNewOrder?.(order.id) ? 'ring-2 ring-vd-infoChipText ring-offset-1' : '';
            return (
              <div
                key={order.id}
                onClick={() => onOpenOrder(order)}
                className={`flex cursor-pointer items-center gap-3 border-t border-vd-divider px-5 py-3 transition hover:bg-vd-muted ${highlight} ${pay.isFailed ? 'ring-1 ring-inset ring-vd-danger' : ''}`}
              >
                {/* Left block: id · chip · customer on line 1, item summary on
                    line 2 — two lines so every field fits at a 654px column. */}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 text-sm font-semibold text-vd-text">#{order.order_number}</span>
                    <span className={`shrink-0 rounded-vd-pill px-2 py-0.5 text-xs font-semibold ${chipInfo.cls}`}>
                      {chipInfo.label}
                    </span>
                    <span className={`shrink-0 rounded-vd-pill px-2 py-0.5 text-xs font-semibold ${pay.cls}`}>
                      {pay.label}
                    </span>
                    <span className="truncate text-[13px] text-vd-body">
                      {order.customer_name || '—'}{' '}
                      <span className="text-vd-meta">· {(order.order_type || '').replace('_', ' ')}</span>
                    </span>
                  </div>
                  <p className="truncate text-xs text-vd-meta">{summary || 'No items'}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className={`whitespace-nowrap text-xs font-semibold ${elapsedCls}`}>{elapsed(mins)}</span>
                  <span className="w-20 whitespace-nowrap text-right text-sm font-semibold text-vd-text tabular-nums">
                    {currency} {order.total_amount?.toFixed(2)}
                  </span>
                  {/* A failed card charge can never be accepted with one press:
                      the red "… anyway" press only reveals the confirmation;
                      the second press calls onAcceptFailed, which acknowledges
                      the order unpaid before it advances (same treatment as
                      Order Management's row and the kitchen's filter). */}
                  {pay.isFailed ? (
                    confirmFailedId === order.id ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setConfirmFailedId(null); }}
                          className="h-9 rounded-vd-control border border-vd-border bg-vd-card px-2.5 text-[13px] font-semibold text-vd-body"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setConfirmFailedId(null); onAcceptFailed?.(order, action.next); }}
                          className="h-9 rounded-vd-control bg-vd-danger px-3 text-[13px] font-semibold text-white hover:opacity-90"
                        >
                          Accept anyway
                        </button>
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center gap-2">
                        {/* One-click cancel: resolves the failed order
                            server-side and the red card leaves the strip. */}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onFailCancel?.(order); }}
                          className="h-9 rounded-vd-control border border-vd-danger px-3 text-[13px] font-semibold text-vd-danger hover:bg-vd-dangerChip"
                        >
                          Cancel order
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setConfirmFailedId(order.id); }}
                          className="h-9 rounded-vd-control bg-vd-danger px-3 text-[13px] font-semibold text-white hover:opacity-90"
                        >
                          {action.label} anyway
                        </button>
                      </div>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onStatusChange({ id: order.id, status: action.next, from: order.status }); }}
                      className={`h-9 rounded-vd-control px-3 text-[13px] font-semibold transition hover:opacity-90 ${
                        filled ? 'bg-vd-accent text-white' : 'border border-vd-border bg-vd-card text-vd-body'
                      }`}
                    >
                      {action.label}
                    </button>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        aria-label="More actions"
                        className="flex h-9 w-9 items-center justify-center rounded-vd-control text-vd-meta transition hover:bg-vd-muted hover:text-vd-body"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onOpenOrder(order)}>View details</DropdownMenuItem>
                      {onCancelOrder && order.status !== 'cancelled' && order.status !== 'delivered' && (
                        <DropdownMenuItem className="text-vd-dangerChipText" onClick={() => onCancelOrder(order)}>
                          Cancel order
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}