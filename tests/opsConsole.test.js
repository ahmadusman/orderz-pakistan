import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  applyOpsFilters, scopeOrders, opsStatusCounts, channelOf, statusTabMatches,
} from '../src/lib/opsFilters';
import {
  refundFromPanel, refundPayload, recordCodCollected, codCollectionPayload, moneyDue,
} from '../src/lib/opsMoney';
import { riderFloat } from '../src/lib/cashCompute';
import { riderGate } from '../base44/shared/orderStatusGate';

const read = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

// ─── 1. COD collection from the panel appears in the derived rider float ────
describe('panel COD collection', () => {
  it('routes through manageRiderDelivery mark_delivered — never a direct order write', async () => {
    const calls = [];
    const spy = async (fn, payload) => { calls.push([fn, payload]); return { ok: true }; };

    await recordCodCollected(spy, { dispatchId: 'd1', amount: 12.5 });

    expect(calls).toEqual([
      ['manageRiderDelivery', { action: 'mark_delivered', dispatch_id: 'd1', cash_collected: true, cash_amount: 12.5 }],
    ]);
    expect(JSON.stringify(calls[0][1])).not.toMatch(/payment_status|delivery_rider_id/);
    // Refuses to write without a dispatch record instead of inventing one.
    await expect(recordCodCollected(spy, { dispatchId: null, amount: 5 })).rejects.toThrow();
  });

  it('shows up in the derived rider float (orders − settlements − write-offs)', () => {
    // The canonical collection records the order as paid and keeps the rider
    // attribution; the float Cash Management and Day End derive picks it up.
    const codOrder = {
      delivery_rider_id: 'r1', payment_method: 'cod', status: 'delivered',
      payment_status: 'paid', total_amount: 25, refund_total: 0,
    };
    const float = riderFloat('r1', [codOrder], []);
    expect(float.expected).toBe(25);
    expect(float.outstanding).toBe(25);

    // Once the rider settles (a rider_settlement movement), outstanding drops.
    const settled = riderFloat('r1', [codOrder], [{ rider_id: 'r1', type: 'rider_settlement', amount: 25 }]);
    expect(settled.outstanding).toBe(0);
  });

  it('the panel never writes to the Order entity directly', () => {
    expect(read('src/components/ops/OrderDetailPanel.jsx')).not.toMatch(/entities\.Order\.update/);
  });
});

// ─── 2. The rider gate still rejects an unassigned delivery order ──────────
describe('rider gate server enforcement', () => {
  const selfDelivery = { delivery_type: 'delivery', source: 'online' };

  it('blocks out_for_delivery and delivered with no rider on record', () => {
    expect(riderGate(selfDelivery, 'out_for_delivery', [])?.code).toBe('rider_required');
    expect(riderGate(selfDelivery, 'delivered', [])?.code).toBe('rider_required');
  });

  it('passes once a rider is on record, or for pickup / aggregator / active Uber dispatch', () => {
    expect(riderGate({ ...selfDelivery, delivery_rider_id: 'r1' }, 'out_for_delivery', [])).toBeNull();
    expect(riderGate({ delivery_type: 'pickup' }, 'delivered', [])).toBeNull();
    expect(riderGate({ ...selfDelivery, source: 'aggregator' }, 'delivered', [])).toBeNull();
    expect(riderGate(selfDelivery, 'delivered', [{ partner: 'uber_direct', status: 'dispatched' }])).toBeNull();
    // A cancelled/failed external dispatch does NOT fulfil the order.
    expect(riderGate(selfDelivery, 'delivered', [{ partner: 'uber_direct', status: 'failed' }])?.code).toBe('rider_required');
  });

  it('the dashboard rows pre-flight the same gate and the panel hosts the resolution', () => {
    const pageSrc = read('src/pages/OrderManagement.jsx');
    expect(pageSrc).toMatch(/checkRiderGate/);
    // The dashboard surface no longer opens the gate modal (standalone keeps it).
    expect(read('src/components/ops/OrderRow.jsx')).toMatch(/Needs rider/);
  });
});

// ─── 3. Refunds from the panel route through manageOrderIssue ──────────────
describe('panel refunds', () => {
  it('build the central-refund payload and invoke manageOrderIssue', async () => {
    const calls = [];
    const spy = async (fn, payload) => { calls.push([fn, payload]); return { ok: true }; };

    await refundFromPanel(spy, { orderId: 'o1', kind: 'full', reason: 'other' });
    await refundFromPanel(spy, { orderId: 'o2', kind: 'partial', reason: 'other', customAmount: 4, selectedItemIds: ['i1'] });

    expect(calls[0]).toEqual(['manageOrderIssue', {
      action: 'refund', order_id: 'o1', kind: 'full', reason: 'other', note: '',
      selectedItemIds: [], customAmount: undefined,
    }]);
    expect(calls[1]).toMatchObject(['manageOrderIssue', {
      action: 'refund', order_id: 'o2', kind: 'partial', customAmount: 4, selectedItemIds: ['i1'],
    }]);
    // No direct order write anywhere in the payload.
    expect(JSON.stringify(calls)).not.toMatch(/payment_status/);
  });

  it('moneyDue reflects a refund immediately (what the panel shows)', () => {
    const order = { total_amount: 30, payment_status: 'paid', refund_total: 0 };
    expect(moneyDue(order).due).toBe(0);
    const refunded = { ...order, refund_total: 10 };
    expect(moneyDue(refunded).paid).toBe(20);
    expect(moneyDue(refunded).due).toBe(0);
    expect(moneyDue({ total_amount: 30, payment_status: 'pending', refund_total: 0 }).due).toBe(30);
  });
});

// ─── 4. Every filter scopes both views identically ─────────────────────────
describe('shared filters', () => {
  const orders = [
    { id: 'a', status: 'pending', order_type: 'delivery', delivery_type: 'delivery', order_number: 'ORD-1', customer_name: 'Alia', customer_phone: '0300', created_date: '2026-09-20T10:00:00Z', total_amount: 10 },
    { id: 'b', status: 'preparing', order_type: 'pickup', delivery_type: 'pickup', order_number: 'ORD-2', customer_name: 'Bilal', customer_phone: '0301', created_date: '2026-09-21T10:00:00Z', total_amount: 20 },
    { id: 'c', status: 'delivered', order_type: 'counter', delivery_type: 'counter', order_number: 'ORD-3', customer_name: 'Chen', customer_phone: '0302', created_date: '2026-09-22T10:00:00Z', total_amount: 30 },
    { id: 'd', status: 'cancelled', order_type: 'dine_in', delivery_type: 'dine_in', order_number: 'ORD-4', customer_name: 'Dina', customer_phone: '0303', created_date: '2026-09-23T10:00:00Z', total_amount: 40 },
  ];

  it('channel, search, date and status filters all apply', () => {
    // Channel — counter sales are Walk-in
    expect(channelOf(orders[2])).toBe('walk_in');
    expect(applyOpsFilters(orders, { channel: 'walk_in' }).map((o) => o.id)).toEqual(['c']);
    expect(applyOpsFilters(orders, { channel: 'delivery' }).map((o) => o.id)).toEqual(['a']);
    expect(applyOpsFilters(orders, {}).map((o) => o.id)).toEqual(['a', 'b', 'c', 'd']);

    // Search across order number, name and phone
    expect(applyOpsFilters(orders, { search: 'bilal' }).map((o) => o.id)).toEqual(['b']);
    expect(applyOpsFilters(orders, { search: 'ORD-3' }).map((o) => o.id)).toEqual(['c']);
    expect(applyOpsFilters(orders, { search: '0303' }).map((o) => o.id)).toEqual(['d']);

    // Date range
    expect(applyOpsFilters(orders, { dateFrom: '2026-09-21', dateTo: '2026-09-22' }).map((o) => o.id)).toEqual(['b', 'c']);

    // Status tabs
    expect(applyOpsFilters(orders, { statusTab: 'today' }).map((o) => o.id)).toEqual([]); // fixtures are from past days
    expect(applyOpsFilters(orders, { statusTab: 'new' }).map((o) => o.id)).toEqual(['a']);
    expect(applyOpsFilters(orders, { statusTab: 'preparing' }).map((o) => o.id)).toEqual(['b']);
    expect(applyOpsFilters(orders, { statusTab: 'completed' }).map((o) => o.id)).toEqual(['c']);
    expect(applyOpsFilters(orders, { statusTab: 'cancelled' }).map((o) => o.id)).toEqual(['d']);

    // Filters compose
    expect(applyOpsFilters(orders, { statusTab: 'completed', channel: 'walk_in' }).map((o) => o.id)).toEqual(['c']);
  });

  it('tab counts reflect the other active filters', () => {
    const scoped = scopeOrders(orders, { channel: 'delivery' });
    expect(opsStatusCounts(scoped)).toMatchObject({ all: 1, new: 1, preparing: 0, completed: 0 });
  });

  it('both views consume the SAME filtered set from the page', () => {
    const page = read('src/pages/OrderManagement.jsx');
    const listProps = page.match(/<OpsListView[\s\S]*?\/>/)?.[0] || '';
    const boardProps = page.match(/<DeliveryBoardView[\s\S]*?\/>/)?.[0] || '';
    expect(listProps).toContain('orders={filteredOrders}');
    expect(boardProps).toContain('orders={filteredOrders}');
    // One filter row only — the views carry no filters of their own.
    const listView = read('src/components/ops/OpsListView.jsx');
    const boardView = read('src/components/ops/DeliveryBoardView.jsx');
    expect(listView).not.toMatch(/OpsHeader/);
    expect(boardView).not.toMatch(/OpsHeader/);
  });

  // An udhaar order is a REAL, workable order from the moment it is rung — it
  // is never held back because it is unpaid. Payment state only ever narrows
  // the list when staff switch the "Unpaid / Udhaar" filter ON.
  it('an unpaid udhaar order is listed like any other order', () => {
    const udhaar = {
      id: 'u1', status: 'confirmed', order_type: 'counter',
      payment_method: 'credit', payment_status: 'pending',
      created_date: new Date().toISOString(),
    };
    // Every status tab that matches its STATUS keeps it.
    expect(statusTabMatches(udhaar, 'today')).toBe(true);
    expect(statusTabMatches(udhaar, 'new')).toBe(true);
    expect(statusTabMatches(udhaar, 'all')).toBe(true);
    // And it survives scoping untouched — default filters, no date range.
    expect(scopeOrders([udhaar], {}).map((o) => o.id)).toEqual(['u1']);
    // The payment filter is the only thing that narrows to it, and it is opt-in.
    expect(scopeOrders([udhaar], { unpaidUdhaar: true }).map((o) => o.id)).toEqual(['u1']);
    expect(scopeOrders([{ ...udhaar, id: 'cash', payment_method: 'cash' }], { unpaidUdhaar: true })).toEqual([]);
  });

  it('the Unpaid / Udhaar filter is wired to the page and off by default', () => {
    const page = read('src/pages/OrderManagement.jsx');
    expect(page).toContain('const [unpaidOnly, setUnpaidOnly] = useState(false);');
    expect(page).toContain('unpaidUdhaar: unpaidOnly');
    expect(page).toContain('onToggleUnpaid');
    const header = read('src/components/ops/OpsHeader.jsx');
    expect(header).toContain('Unpaid / Udhaar');
  });
});