// Money actions for the order detail panel. Every write goes through an
// EXISTING canonical path — the panel never writes to the Order entity
// directly:
//   · refunds              → manageOrderIssue (action: 'refund'), the central
//     refund workflow every other surface uses (so it reconciles at Day End).
//   · COD rider collection → manageRiderDelivery (action: 'mark_delivered',
//     cash_collected) — the same path the rider's own flow uses. It records
//     the collection (RiderCashCollection) and stamps the order paid; the
//     derived rider float (shared/cashCompute riderFloat: COD orders −
//     settlements − write-offs) picks the order up, so Cash Management and
//     Day End reflect it with no second step.
// `invoke` is injected so tests can assert the exact call without a network.

import { amountPaidOf } from './cashCompute';

export function codCollectionPayload(dispatchId, amount, shortfallReason) {
  return {
    action: 'mark_delivered',
    dispatch_id: dispatchId,
    cash_collected: true,
    cash_amount: Math.max(0, Number(amount) || 0),
    // Required by the server when less than the order total was collected —
    // the reason is recorded against the ORDER (cod_shortfall), never the rider.
    ...(shortfallReason ? { shortfall_reason: shortfallReason } : {}),
  };
}

export async function recordCodCollected(invoke, { dispatchId, amount, shortfallReason }) {
  if (!dispatchId) {
    throw new Error('This order has no in-house dispatch record — cash collection is recorded through the rider flow.');
  }
  return invoke('manageRiderDelivery', codCollectionPayload(dispatchId, amount, shortfallReason));
}

export function refundPayload(orderId, { kind = 'full', reason = '', note = '', selectedItemIds = [], customAmount } = {}) {
  return {
    action: 'refund',
    order_id: orderId,
    kind,
    reason,
    note,
    selectedItemIds: kind === 'partial' ? selectedItemIds : [],
    customAmount: kind === 'partial' ? customAmount : undefined,
  };
}

// RefundSection.submit() hands over the SAME shape manageOrderIssue expects
// (order_id, plus its action/kind/reason/…), so accept that exactly. The
// orderId alias stays so no caller silently sends order_id: undefined again —
// the bug this guard replaced: every panel refund died on the server's
// "order_id is required" check.
export async function refundFromPanel(invoke, { orderId, order_id = orderId, ...opts }) {
  return invoke('manageOrderIssue', refundPayload(order_id, opts));
}

// Live money figures for the panel: paid / refunded / still due. Derived from
// the order itself (total − succeeded refunds, gated on payment status) so
// the panel updates immediately after any money action invalidates the
// orders query. Day End's expected cash derives from the same orders through
// shared/cashCompute — no second step anywhere.
export function moneyDue(order) {
  const total = Number(order?.total_amount) || 0;
  const refunded = Math.min(total, Number(order?.refund_total) || 0);
  // Paid = what was actually collected (amount_paid; legacy orders fall back
  // to their payment_status) — a short COD order shows the real cash in.
  const paid = Math.max(0, Math.round((Math.min(amountPaidOf(order), total) - refunded) * 100) / 100);
  const due = Math.max(0, Math.round((total - refunded - paid) * 100) / 100);
  return { total, refunded, paid, due };
}