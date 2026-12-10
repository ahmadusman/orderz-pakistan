import React from 'react';
import { createPageUrl } from '@/utils';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';

// Recent orders table (operate band, left column). Replaces the old card
// grid — same order data and the same status-update flow.
// Columns: 110px · minmax(0,1fr) · 90px · 100px · 150px; below 900px the Type
// column hides rather than squashing the row.
const GRID =
  'grid grid-cols-[110px_minmax(0,1fr)_90px_100px_150px] gap-2 max-[899px]:grid-cols-[110px_minmax(0,1fr)_100px_150px]';

const STATUS_DOT = {
  pending: 'bg-vd-infoChipText',
  confirmed: 'bg-vd-infoChipText',
  preparing: 'bg-vd-warnChipText',
  ready: 'bg-vd-accentText',
  delivered: 'bg-vd-accent',
  cancelled: 'bg-vd-dangerChipText',
};

export default function RecentOrdersCard({ orders, currency, onStatusChange, navigate }) {
  return (
    <div className="vd-card overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4">
        <h2 className="vd-h2">Recent orders</h2>
        <button
          type="button"
          onClick={() => navigate(createPageUrl('OrderManagement'))}
          className="text-[13px] font-semibold text-vd-accent hover:underline"
        >
          View all
        </button>
      </div>

      {/* Fixed-column table: on narrow viewports the columns are preserved and
          the table scrolls horizontally inside the card instead of clipping.
          The min widths match the active column template + row padding. */}
      <div className="overflow-x-auto">
        <div className="min-w-[424px] min-[900px]:min-w-[522px]">
          <div className={`${GRID} items-center border-b border-vd-divider bg-vd-muted px-5 py-2.5 text-xs font-semibold text-vd-meta`}>
            <span>Order</span>
            <span>Customer</span>
            <span className="max-[899px]:hidden">Type</span>
            <span className="text-right">Total</span>
            <span>Status</span>
          </div>

          {orders.map((order) => {
            const dot = STATUS_DOT[order.status] || 'bg-vd-meta';
            return (
              <div key={order.id} className={`${GRID} items-center border-t border-vd-divider px-5 py-3`}>
                <button
                  type="button"
                  onClick={() => navigate(createPageUrl('OrderManagement'))}
                  className="truncate text-left text-[13px] font-semibold text-vd-accent hover:underline"
                >
                  #{order.order_number}
                </button>
                <span className="truncate text-[13px] text-vd-body">{order.customer_name || '—'}</span>
                <span className="max-[899px]:hidden truncate text-[13px] text-vd-body">
                  {(order.order_type || '—').replace('_', ' ')}
                </span>
                <span className="whitespace-nowrap text-right text-[13px] font-semibold text-vd-text tabular-nums">
                  {currency} {order.total_amount?.toFixed(2)}
                </span>
                <Select
                  value={order.status}
                  onValueChange={(s) => onStatusChange({ id: order.id, status: s })}
                >
                  <SelectTrigger className="h-7 w-full rounded-vd-control border border-vd-divider bg-vd-card text-xs font-medium text-vd-body">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
                      <span className="truncate capitalize">{order.status}</span>
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="preparing">Preparing</SelectItem>
                    <SelectItem value="ready">Ready</SelectItem>
                    <SelectItem value="delivered">Delivered</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}