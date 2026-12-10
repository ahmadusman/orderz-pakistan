import { describe, it, expect } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OrderDetailPanel from '@/components/ops/OrderDetailPanel';
import {
  showCancel, showRefund, showRecordPayment, showCodCollection, showDeliveryColumn,
} from '@/lib/panelVisibility';

// THE RULE: the expanded order panel shows what the vendor can DO on THIS
// order. A delivered, unpaid, delivery order must render NO cancel section,
// NO refund form, NO COD block and NO inline issue form — and each of those
// must appear under the state where it applies.

const VENDOR = { vendor_currency: 'CAD' };

const DELIVERED_UNPAID_DELIVERY = {
  id: 'ord_du1',
  order_number: '1042',
  status: 'delivered',
  delivery_type: 'delivery',
  order_type: 'delivery',
  source: 'web_menu',
  payment_status: 'pending',
  payment_method: 'cash',
  total_amount: 25.5,
  refund_total: 0,
  subtotal: 20,
  tax_amount: 2.5,
  delivery_fee: 3,
  items: [{ menu_item_id: 'i1', name: 'Burger', quantity: 2, price: 10, subtotal: 20 }],
};

const PENDING_DELIVERY = {
  ...DELIVERED_UNPAID_DELIVERY,
  id: 'ord_pd1',
  status: 'preparing',
  delivery_rider_id: 'r1',
  delivery_rider_name: 'Jason',
  delivery_rider_phone: '+1 639 538 3222',
};

const PAID_PICKUP = {
  ...DELIVERED_UNPAID_DELIVERY,
  id: 'ord_pp1',
  status: 'delivered',
  delivery_type: 'pickup',
  order_type: 'pickup',
  payment_status: 'paid',
  payment_method: 'card',
};

const COD_OUT_WITH_RIDER = {
  ...DELIVERED_UNPAID_DELIVERY,
  id: 'ord_cod1',
  status: 'out_for_delivery',
};

const IN_HOUSE_DISPATCH = {
  id: 'dsp_1',
  order_id: 'ord_cod1',
  partner: 'in_house',
  status: 'dispatched',
};

// JSX SSR inserts comment markers between text and expressions — strip them
// (plus tags) so label assertions match what the vendor actually reads.
const asText = (html) => html.replace(/<!-- -->/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

const renderPanel = (order, extraProps = {}) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToString(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(OrderDetailPanel, {
        order,
        vendor: VENDOR,
        riders: [{ id: 'r1', name: 'Jason', phone: '+1 639 538 3222', vehicle_type: 'bike', is_active: true }],
        dispatches: extraProps.dispatches || [],
        onAssignRider: () => {},
        onOpenRoster: () => {},
        onIssueAction: () => {},
        onRefund: () => {},
        onCodCollected: () => {},
        onRecordPayment: () => {},
        onUberAction: () => {},
        issuePending: false,
      })
    )
  );
};

const predicates = (order, due) => ({
  cancel: showCancel(order),
  refund: showRefund(order),
  recordPayment: showRecordPayment(order, due),
});

describe('order detail panel — action-only visibility (the rule)', () => {
  it('a delivered, unpaid, delivery order renders NO cancel section, NO refund form, NO COD block, NO inline issue form', () => {
    const html = renderPanel(DELIVERED_UNPAID_DELIVERY);

    // No cancel affordance anywhere (the overflow omits it entirely).
    expect(/Cancel order/.test(html)).toBe(false);
    // No refund form — and no "paid orders only" explanation card either.
    expect(/Issue refund|Record refund/.test(html)).toBe(false);
    expect(/paid orders only/.test(html)).toBe(false);
    // No COD block — and no explanation of the dispatch-record requirement.
    expect(/Cash on delivery — rider collected/.test(html)).toBe(false);
    expect(/recorded through the rider flow/.test(html)).toBe(false);
    // No inline issue form (it lives behind the overflow's small dialog).
    expect(/Report an issue/.test(html)).toBe(false);
    expect(/What went wrong\?/.test(html)).toBe(false);
    // No "delivered orders can't be cancelled" disabled explanation.
    expect(/can.t be cancelled/.test(html)).toBe(false);
  });

  it('the delivered, unpaid, delivery order still shows everything the vendor CAN do', () => {
    const html = renderPanel(DELIVERED_UNPAID_DELIVERY);
    // Delivery column with the assign control (no rider on this order).
    expect(/Delivery/.test(html)).toBe(true);
    expect(/Choose rider…/.test(html)).toBe(true);
    // Money state + the record-a-payment action (a balance is due).
    expect(/Still due/.test(html)).toBe(true);
    expect(/Mark paid/.test(html)).toBe(true);
    // The toolbar row.
    expect(/Send update on WhatsApp|History/.test(html)).toBe(true);
  });

  it('each gated action appears under the state where it applies — predicates', () => {
    // Cancel: available before delivery, gone once delivered or cancelled.
    expect(predicates(PENDING_DELIVERY, 25.5).cancel).toBe(true);
    expect(predicates(DELIVERED_UNPAID_DELIVERY, 25.5).cancel).toBe(false);
    expect(predicates({ ...PENDING_DELIVERY, status: 'cancelled' }, 25.5).cancel).toBe(false);

    // Refund: paid orders only (or already partially refunded).
    expect(predicates(PAID_PICKUP, 0).refund).toBe(true);
    expect(predicates(DELIVERED_UNPAID_DELIVERY, 25.5).refund).toBe(false);
    expect(predicates({ ...DELIVERED_UNPAID_DELIVERY, refund_total: 5 }, 25.5).refund).toBe(true);

    // Record a payment: only while a balance is due on a live order.
    expect(predicates(DELIVERED_UNPAID_DELIVERY, 25.5).recordPayment).toBe(true);
    expect(predicates(PAID_PICKUP, 0).recordPayment).toBe(false);

    // COD collection: COD + balance due + out with an active in-house dispatch.
    expect(showCodCollection({ order: COD_OUT_WITH_RIDER, due: 25.5, inHouseDispatch: IN_HOUSE_DISPATCH })).toBe(true);
    expect(showCodCollection({ order: DELIVERED_UNPAID_DELIVERY, due: 25.5, inHouseDispatch: IN_HOUSE_DISPATCH })).toBe(false);
    expect(showCodCollection({ order: COD_OUT_WITH_RIDER, due: 25.5, inHouseDispatch: null })).toBe(false);
    expect(showCodCollection({ order: { ...COD_OUT_WITH_RIDER, payment_method: 'card' }, due: 25.5, inHouseDispatch: IN_HOUSE_DISPATCH })).toBe(false);

    // Delivery column: own-rider delivery orders only.
    expect(showDeliveryColumn(PENDING_DELIVERY)).toBe(true);
    expect(showDeliveryColumn(PAID_PICKUP)).toBe(false);
    expect(showDeliveryColumn({ ...PENDING_DELIVERY, source: 'aggregator' })).toBe(false);
  });

  it('the refund form renders for a paid order — in the Money column, on the real panel', () => {
    const html = renderPanel(PAID_PICKUP);
    const moneySection = html.slice(html.indexOf('>Money<'));
    // The primary refund button, not the legacy form.
    expect(/Refund CAD 25\.50/.test(asText(moneySection))).toBe(true);
  });

  it('the COD block renders when the rider flow can genuinely record the collection', () => {
    const html = renderPanel(COD_OUT_WITH_RIDER, { dispatches: [IN_HOUSE_DISPATCH] });
    expect(/Cash on delivery — rider collected/.test(html)).toBe(true);
    expect(/Collected/.test(html)).toBe(true);
  });

  it('cancel is reachable for a cancellable order — overflow item, gated on showCancel', () => {
    // The overflow renders the cancel item only through the showCancel gate.
    const panelSource = readFileSync('src/components/ops/OrderDetailPanel.jsx', 'utf8');
    expect(panelSource).toMatch(/cancelAvailable=\{showCancel\(order\)\}/);
    // A closed dropdown does not emit its items, so assert the wiring: the
    // toolbar's menu carries the item, and showCancel is true pre-delivery.
    const toolbarSource = readFileSync('src/components/ops/panel/PanelToolbar.jsx', 'utf8');
    expect(toolbarSource).toMatch(/\{cancelAvailable &&/);
    expect(showCancel(PENDING_DELIVERY)).toBe(true);
  });

  it('report-an-issue is reachable on every order — overflow item opening a small dialog, never inline', () => {
    const toolbarSource = readFileSync('src/components/ops/panel/PanelToolbar.jsx', 'utf8');
    // The issue form is inside the issue dialog, not expanded on the panel.
    expect(toolbarSource).toMatch(/dialog === 'issue'[\s\S]*IssueSection/);
    // And the overflow always offers it (no state gate on the issue item).
    expect(toolbarSource).toMatch(/Report an issue/);
  });
});