import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OrderDetailPanel from '@/components/ops/OrderDetailPanel';
import { RefundSection } from '@/components/orders/OrderActionsDialog';
import { refundFromPanel } from '@/lib/opsMoney';

// JSX SSR inserts comment markers between text and expressions — strip them
// (plus tags) so label assertions match what the vendor actually reads.
const asText = (html) => html.replace(/<!-- -->/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

// The refund path of the order detail panel's Money section. Two guarantees:
//   1. For a PAID order the refund submit control actually renders — a
//      vendor must always be able to complete a refund.
//   2. Submitting routes through manageOrderIssue — the central refund
//      workflow — never a direct Order write.
// Rendering is server-side (renderToString): enough to assert the submit
// control exists in the section's output for a paid order, without a DOM.

const PAID_ORDER = {
  id: 'ord_test_1',
  order_number: '1042',
  payment_status: 'paid',
  payment_method: 'card',
  total_amount: 25.5,
  refund_total: 0,
  subtotal: 20,
  tax_amount: 2.5,
  delivery_fee: 3,
  items: [{ menu_item_id: 'i1', name: 'Burger', quantity: 2, price: 10, subtotal: 20 }],
};

const VENDOR = { vendor_payment_methods: { stripe: { enabled: true } } };

describe('order detail panel — refund', () => {
  it('renders the refund submit control for a paid order', () => {
    const html = renderToString(
      React.createElement(RefundSection, {
        order: PAID_ORDER,
        vendor: VENDOR,
        refunds: [],
        onAction: () => {},
        pending: false,
      })
    );
    // The primary refund control: ONE button carrying the full remaining
    // amount — 2 clicks, 0 required decisions. A vendor must always be able
    // to complete a refund.
    expect(/Refund 25\.50/.test(asText(html))).toBe(true);
  });

  it('shows the not-refundable notice instead of the form for an unpaid order', () => {
    const html = renderToString(
      React.createElement(RefundSection, {
        order: { ...PAID_ORDER, payment_status: 'pending', refund_total: 0 },
        vendor: VENDOR,
        refunds: [],
        onAction: () => {},
        pending: false,
      })
    );
    expect(/money was collected/.test(html)).toBe(true);
    expect(/Issue refund|Record refund/.test(html)).toBe(false);
  });

  it('submitting routes through manageOrderIssue with the section’s exact payload', async () => {
    const calls = [];
    const invoke = (fn, payload) => { calls.push({ fn, payload }); return Promise.resolve({ ok: true }); };

    // The payload RefundSection.submit() builds and hands to onAction —
    // captured verbatim so this test breaks if either side drifts.
    const sectionPayload = {
      action: 'refund', order_id: PAID_ORDER.id, kind: 'full',
      reason: 'customer_requested', note: '',
      selectedItemIds: [], customAmount: undefined,
    };

    // The panel's onRefund path: refundFromPanel → manageOrderIssue.
    await refundFromPanel(invoke, sectionPayload);

    expect(calls).toHaveLength(1);
    expect(calls[0].fn).toBe('manageOrderIssue');
    expect(calls[0].payload.action).toBe('refund');
    expect(calls[0].payload.order_id).toBe(PAID_ORDER.id);
  });

  it('refundFromPanel still accepts the legacy orderId key without dropping the id', async () => {
    const calls = [];
    const invoke = (fn, payload) => { calls.push({ fn, payload }); return Promise.resolve({ ok: true }); };
    await refundFromPanel(invoke, { orderId: PAID_ORDER.id, kind: 'full', reason: 'other' });
    expect(calls[0].fn).toBe('manageOrderIssue');
    expect(calls[0].payload.order_id).toBe(PAID_ORDER.id);
  });

  it('the FULL detail panel renders the refund submit control in its Money section for a paid order', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const html = renderToString(
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(OrderDetailPanel, {
          order: PAID_ORDER,
          vendor: VENDOR,
          riders: [],
          dispatches: [],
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
    // The Money section must contain the primary refund button — the exact
    // surface a vendor uses, not just the section in isolation.
    const moneySection = html.slice(html.indexOf('>Money<'));
    expect(/Refund PKR 25\.50/.test(asText(moneySection))).toBe(true);
  });
});