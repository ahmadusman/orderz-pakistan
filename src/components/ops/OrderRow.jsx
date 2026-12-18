import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronRight, Truck } from 'lucide-react';
import { moneyDue } from '@/lib/opsMoney';
import { workState } from '@/lib/paymentBadge';
import { isDeliveryFulfilment } from '@/lib/fulfilment';

const STATUS_CHIP = {
  scheduled: 'bg-vd-infoChip text-vd-infoChipText',
  pending: 'bg-vd-infoChip text-vd-infoChipText',
  confirmed: 'bg-vd-infoChip text-vd-infoChipText',
  preparing: 'bg-vd-warnChip text-vd-warnChipText',
  ready: 'bg-vd-accentSoft text-vd-accentText',
  out_for_delivery: 'bg-vd-muted text-vd-body',
  delivered: 'bg-vd-muted text-vd-meta',
  cancelled: 'bg-vd-dangerChip text-vd-dangerChipText',
};

const STATUS_LABEL = {
  scheduled: 'Scheduled', pending: 'New', confirmed: 'Confirmed', preparing: 'Preparing',
  ready: 'Ready', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
};

// The next status in the order's lifecycle, or null at a terminal state.
export function NEXT_STATUS(order) {
  const isDelivery = isDeliveryFulfilment(order);
  const map = {
    scheduled: 'confirmed',
    pending: 'confirmed',
    confirmed: 'preparing',
    preparing: 'ready',
    ready: isDelivery ? 'out_for_delivery' : 'delivered',
    out_for_delivery: 'delivered',
  };
  return map[order?.status] || null;
}

// One list row. The rider gate renders as a STATE ON THE ROW — a "Needs
// rider" chip with the advance action disabled and the reason attached;
// clicking the row (or the chip) expands the in-place detail panel, whose
// Delivery section carries the resolution paths. Server-side enforcement in
// updateOrderStatus is unchanged — this is the pre-flight mirror only.
//
// PAYMENT STATE is rendered prominently on every row (paymentBadge), never
// buried in the panel. A FAILED card charge is unmistakable: red ring on the
// card, red "Payment failed" chip, and the advance action is REPLACED by a
// two-step "Cook anyway" confirmation — a declined order can only reach the
// kitchen through that deliberate click (the kitchen itself filters failed
// orders out; the acknowledgement sets payment_status back to pending).
export default function OrderRow({
  order, currency, expanded, onToggle, gate, onAdvance, advanceBusy,
  onAcknowledgeFailed,
  onFailCancel,
}) {
  const next = NEXT_STATUS(order);
  const due = moneyDue(order);
  const terminal = ['delivered', 'cancelled'].includes(order.status);
  const pay = workState(order);
  const [confirmCook, setConfirmCook] = useState(false);

  return (
    <div className={`vd-card overflow-hidden ${expanded ? 'border-vd-accent' : ''} ${pay.isFailed ? 'ring-1 ring-vd-danger' : ''}`}>
      <button type="button" onClick={onToggle} className="flex w-full items-start gap-2 px-4 py-3 text-left sm:items-center">
        {expanded
          ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-vd-meta sm:mt-0" />
          : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-vd-meta sm:mt-0" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-vd-text">#{order.order_number}</span>
            <Badge className={`${STATUS_CHIP[order.status] || 'bg-vd-muted text-vd-body'} border-0 text-xs`}>
              {STATUS_LABEL[order.status] || order.status}
            </Badge>
            <Badge className={`${pay.cls} border-0 text-xs`}>{pay.label}</Badge>
            {gate && (
              <Badge className="border-0 bg-vd-warnChip text-xs text-vd-warnChipText">
                <Truck className="mr-1 h-3 w-3" />Needs rider
              </Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-[13px] text-vd-meta">
            {order.customer_name} · {new Date(order.created_date).toLocaleString()}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-vd-text">{currency} {Number(order.total_amount || 0).toFixed(2)}</p>
          {due.due > 0 && (
            <p className="text-[11px] text-vd-warnText">{currency} {due.due.toFixed(2)} due</p>
          )}
        </div>
      </button>

      {pay.isFailed ? (
        <div className="flex items-center justify-between gap-2 border-t border-vd-divider bg-vd-dangerChip px-4 py-2">
          {confirmCook ? (
            <>
              <p className="text-xs font-medium text-vd-dangerChipText">
                The customer's card was declined. Cook this order without payment?
              </p>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant="outline" onClick={() => setConfirmCook(false)} className="bg-white">
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={advanceBusy}
                  onClick={() => { setConfirmCook(false); onAcknowledgeFailed(order); }}
                  className="shrink-0 bg-vd-danger text-white hover:opacity-90"
                >
                  Cook anyway
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-vd-dangerChipText">
                Card charge failed — the kitchen will not see this order.
              </p>
              <div className="flex shrink-0 gap-2">
                {/* One-click cancel: resolves the failed order server-side
                    (manageOrderIssue cancel, reason 'payment_failed') and the
                    red card leaves the board. "Cook anyway" keeps its two-step
                    acknowledgement — cancelling is the deliberate-free press. */}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onFailCancel?.(order)}
                  className="shrink-0 border-vd-danger text-vd-danger hover:bg-white"
                >
                  Cancel order
                </Button>
                <Button
                  size="sm"
                  disabled={advanceBusy}
                  onClick={() => setConfirmCook(true)}
                  className="shrink-0 bg-vd-danger text-white hover:opacity-90"
                >
                  Cook anyway
                </Button>
              </div>
            </>
          )}
        </div>
      ) : next && !terminal && (
        <div className="flex items-center justify-between gap-2 border-t border-vd-divider bg-vd-muted px-4 py-2">
          {gate ? (
            <p className="text-xs text-vd-warnText">{gate.reason} Tap the order to assign one.</p>
          ) : (
            <p className="text-xs text-vd-meta">Advance to {STATUS_LABEL[next] || next}</p>
          )}
          <Button
            size="sm"
            disabled={!!gate || advanceBusy}
            onClick={() => onAdvance(order.id, next)}
            className="shrink-0 bg-vd-accent text-white hover:opacity-90"
          >
            {STATUS_LABEL[next] || next}
          </Button>
        </div>
      )}
    </div>
  );
}