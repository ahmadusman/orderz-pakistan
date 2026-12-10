import React from 'react';
import EmptyState from '@/components/dashboard/EmptyState';
import OrderRow from '@/components/ops/OrderRow';
import { ShoppingBag } from 'lucide-react';

// VIEW 1 — LIST. One row per order; tapping a row expands the shared detail
// panel IN PLACE (desktop). On a phone the page opens the same panel in a
// full-height sheet instead — the row list here is identical, only the panel
// container differs (handled by the page). Receives the SAME filtered order
// set as the Delivery board — the filter row lives above both views.
export default function OpsListView({
  orders, currency, isLoading,
  expandedId, onToggle, gateFor, onAdvance, advanceBusy,
  onAcknowledgeFailed,
  onFailCancel,
  renderPanel,
}) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="vd-card h-20 animate-pulse bg-vd-muted" />)}
      </div>
    );
  }
  if (!orders.length) {
    return (
      <div className="vd-card p-6">
        <EmptyState icon={ShoppingBag} title="No orders match" description="Try a different status tab, channel or date range." />
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {orders.map((order) => (
        <div key={order.id}>
          <OrderRow
            order={order}
            currency={currency}
            expanded={expandedId === order.id}
            onToggle={() => onToggle(order)}
            gate={gateFor(order)}
            onAdvance={onAdvance}
            advanceBusy={advanceBusy}
            onAcknowledgeFailed={onAcknowledgeFailed}
            onFailCancel={onFailCancel}
          />
          {/* In-place expansion — the same OrderDetailPanel the board opens. */}
          {expandedId === order.id && (
            <div className="mt-2">{renderPanel(order)}</div>
          )}
        </div>
      ))}
    </div>
  );
}