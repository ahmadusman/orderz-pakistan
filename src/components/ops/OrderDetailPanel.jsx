import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { moneyDue } from '@/lib/opsMoney';
import { showCancel, showDeliveryColumn } from '@/lib/panelVisibility';
import { isDeliveryFulfilment } from '@/lib/fulfilment';
import { assignedRiderOf } from '@/lib/riderAssignment';
import OrderColumn from '@/components/ops/panel/OrderColumn';
import DeliveryColumn from '@/components/ops/panel/DeliveryColumn';
import MoneyColumn from '@/components/ops/panel/MoneyColumn';
import PanelToolbar from '@/components/ops/panel/PanelToolbar';

// The single order detail panel — one panel, two entry points (the List view
// expands it in place, Delivery board rows open it in a sheet).
//
// THE RULE: show what the vendor can DO on this order. Impossible actions do
// not render as disabled sections with explanations — they do not render at
// all (see src/lib/panelVisibility.js, the single source of those truths).
//
// Layout: a 3-column grid — Order (items + totals), Delivery (own-rider
// orders only; omitted entirely otherwise), Money (payment state + the
// actions available now) — then one full-width toolbar row: WhatsApp ·
// History · Print · ⋯ (Cancel when cancellable, Report an issue in a dialog).
// 3 columns above 1280px; 2 columns 900–1280 with Money dropping to a full
// width second row; 1 column below 900.
export default function OrderDetailPanel({
  order, vendor, riders = [], dispatches = [],
  onAssignRider, onOpenRoster,
  onIssueAction,        // (payload) → manageOrderIssue (cancel / report_issue)
  onRefund,             // (payload) → refundFromPanel → manageOrderIssue 'refund'
  onCodCollected,       // ({ dispatchId, amount }) → manageRiderDelivery mark_delivered
  onRecordPayment,      // ({ method }) → the screen's existing order-payment write
  onUberAction,         // (action, payload) → manageUberDelivery
  whatsappConfig = {},  // WhatsAppStatusConfig { statuses, templates } — {} = defaults
  onWhatsAppOpened,     // ({ orderId, status }) → recordWhatsAppUpdate
  issuePending = false,
  standalone = false,
}) {
  const currency = vendor?.vendor_currency || 'PKR';

  const { data: refunds = [] } = useQuery({
    queryKey: ['order-refunds', order?.id],
    queryFn: () => base44.entities.Refund.filter({ order_id: order.id }, '-issued_at', 100),
    enabled: !!order?.id,
  });
  const { data: issues = [] } = useQuery({
    queryKey: ['order-issues', order?.id],
    queryFn: () => base44.entities.OrderIssue.filter({ order_id: order.id }, '-created_at', 100),
    enabled: !!order?.id,
  });

  const isDelivery = isDeliveryFulfilment(order);
  const aggregator = order?.source === 'aggregator';
  const deliveryColumn = showDeliveryColumn(order);

  const myDispatches = useMemo(
    () => (dispatches || []).filter((d) => d.order_id === order?.id).sort((a, b) => new Date(b.created_date) - new Date(a.created_date)),
    [dispatches, order?.id]
  );
  const activeDispatch = myDispatches.find((d) => !['cancelled', 'failed', 'delivered'].includes(d.status));
  const inHouseDispatch = myDispatches.find((d) => d.partner === 'in_house' && !['cancelled', 'failed', 'delivered'].includes(d.status));
  const failedDispatch = myDispatches.find((d) => d.status === 'failed' && (!d.resolution || d.resolution === 'none'));

  // Live tracking link for the WhatsApp out_for_delivery template, where one exists.
  const trackingUrl = myDispatches.map((d) => d.tracking_url).find(Boolean);

  const { total, refunded, paid, due } = moneyDue(order);

  // WHO HAS THE ORDER: the live in-house DISPATCH is the source of truth; the
  // order's delivery_rider_* is a mirror of it (src/lib/riderAssignment.js).
  const assigned = assignedRiderOf(order, myDispatches, riders);
  const assignedName = assigned?.name || '';
  const assignedPhone = assigned?.phone || '';

  return (
    <div className="grid grid-cols-1 gap-3 min-[900px]:grid-cols-2 xl:grid-cols-3">
      {/* Column 1 — Order (spans 2 when there is no Delivery column) */}
      <div className={`min-w-0 ${deliveryColumn ? '' : 'min-[900px]:col-span-2 xl:col-span-2'}`}>
        <OrderColumn order={order} currency={currency} total={total} />
      </div>

      {/* Column 2 — Delivery (own-rider delivery orders only; nothing otherwise) */}
      {deliveryColumn && (
        <div className="min-w-0">
          <DeliveryColumn
            order={order}
            currency={currency}
            riders={riders}
            assignedName={assignedName}
            assignedPhone={assignedPhone}
            activeDispatch={activeDispatch}
            failedDispatch={failedDispatch}
            onAssignRider={onAssignRider}
            onOpenRoster={onOpenRoster}
            onUberAction={onUberAction}
          />
        </div>
      )}

      {/* Column 3 — Money (full-width second row between 900 and 1280) */}
      <div className="min-w-0 min-[900px]:col-span-2 xl:col-span-1">
        <MoneyColumn
          order={order}
          vendor={vendor}
          currency={currency}
          paid={paid}
          refunded={refunded}
          due={due}
          inHouseDispatch={inHouseDispatch}
          refunds={refunds}
          onRecordPayment={onRecordPayment}
          onCodCollected={onCodCollected}
          onRefund={onRefund}
          issuePending={issuePending}
        />
      </div>

      {/* Toolbar — one full-width row */}
      <div className="min-[900px]:col-span-2 xl:col-span-3">
        <PanelToolbar
          order={order}
          vendor={vendor}
          standalone={standalone}
          whatsappConfig={whatsappConfig}
          trackingUrl={trackingUrl}
          onWhatsAppOpened={onWhatsAppOpened}
          onIssueAction={onIssueAction}
          issuePending={issuePending}
          refunds={refunds}
          issues={issues}
          cancelAvailable={showCancel(order)}
        />
      </div>
    </div>
  );
}