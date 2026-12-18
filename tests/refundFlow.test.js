import { describe, it, expect } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import RefundSection, { RefundConfirmContent } from '@/components/orders/RefundSection';
import { resolveRefundOutcome, refundOutcomeLine } from '@/lib/orderIssues';
import { refundFromPanel } from '@/lib/opsMoney';

// THE REBUILT REFUND FLOW. Common case — a full refund of a paid order — is
// 2 clicks and 0 required decisions:
//   1. "Refund CAD 46.80" (one button, no form around it)
//   2. One honest line + confirm
// The confirmation line is computed at click time from the REAL conditions
// (resolveRefundOutcome mirrors the server). A card order with no payment
// reference must say the refund is recorded only — never that money moves.

// JSX SSR inserts comment markers between text and expressions — strip them
// (plus tags) so label assertions match what the vendor actually reads.
const asText = (html) => html
  .replace(/<!-- -->/g, ' ')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, ' ');

const VENDOR_SQUARE = { vendor_currency: 'CAD', vendor_payment_methods: { square: { enabled: true } } };
const BASE = {
  order_number: '1042', payment_status: 'paid', total_amount: 46.8, refund_total: 0,
  subtotal: 40, tax_amount: 4.8, delivery_fee: 2,
  items: [{ menu_item_id: 'i1', name: 'Burger', quantity: 2, price: 20, subtotal: 40 }],
};
// The audit's headline trap: a card order with NO payment reference. The old
// "Connected · money moves" badge promised a gateway refund that the server
// then silently downgraded to a record.
const CARD_NO_REFERENCE = { ...BASE, id: 'o_noref', payment_method: 'square' };
const CARD_CONNECTED = { ...BASE, id: 'o_card', payment_method: 'square', payment_reference: 'sq_pay_123' };
// Card taken outside OrderFlow (terminal / card on delivery) — always recorded.
const CARD_OFFLINE = { ...BASE, id: 'o_offline', payment_method: 'card', payment_reference: 'ext_1' };
const CASH_ORDER = { ...BASE, id: 'o_cash', payment_method: 'cash' };

const renderConfirm = (order, vendor = VENDOR_SQUARE) => asText(renderToString(
  React.createElement(RefundConfirmContent, {
    order, vendor, currency: 'CAD', onConfirm: () => {}, pending: false,
  })
));

describe('refund flow — the click-time confirmation states the real outcome', () => {
  it('a card order WITHOUT a payment reference says the refund is recorded, not that money moves', () => {
    const text = renderConfirm(CARD_NO_REFERENCE);
    expect(/no money moves/i.test(text)).toBe(true);
    expect(/Square will return/i.test(text)).toBe(false);
    // The confirm button verb matches the recorded reality.
    expect(/Record refund/.test(text)).toBe(true);
    expect(/Issue refund/.test(text)).toBe(false);
  });

  it('a connected card order (payment reference on file) says money moves', () => {
    const text = renderConfirm(CARD_CONNECTED);
    expect(/Square will return CAD 46\.80 to the customer.s card/.test(text)).toBe(true);
    expect(/3–10 business days/.test(text)).toBe(true);
    expect(/no money moves/i.test(text)).toBe(false);
    expect(/Issue refund/.test(text)).toBe(true);
  });

  it('a cash order says cash is handed back and the till is adjusted', () => {
    const text = renderConfirm(CASH_ORDER);
    expect(/You hand back CAD 46\.80 in cash/.test(text)).toBe(true);
    expect(/records it and adjusts your till/.test(text)).toBe(true);
    expect(/Record refund/.test(text)).toBe(true);
  });

  it('resolveRefundOutcome mirrors the server exactly — the downgrade happens only without a payment reference', () => {
    expect(resolveRefundOutcome(CARD_NO_REFERENCE, VENDOR_SQUARE)).toMatchObject({ mode: 'recorded', destination: 'card', noReference: true });
    expect(resolveRefundOutcome(CARD_CONNECTED, VENDOR_SQUARE)).toMatchObject({ mode: 'connected', noReference: false });
    expect(resolveRefundOutcome(CASH_ORDER, VENDOR_SQUARE)).toMatchObject({ mode: 'recorded', destination: 'cash' });
    // A card taken outside OrderFlow is recorded even with a reference on file.
    expect(resolveRefundOutcome(CARD_OFFLINE, VENDOR_SQUARE)).toMatchObject({ mode: 'recorded', destination: 'card', noReference: false });
  });
});

describe('refund flow — the primary path has no required field', () => {
  it('one button, no mode buttons, no badge, no explainer, no reason — and nothing disabled', () => {
    const html = renderToString(
      React.createElement(RefundSection, {
        order: CARD_CONNECTED, vendor: VENDOR_SQUARE, currency: 'CAD',
        onAction: () => {}, pending: false,
      })
    );
    const text = asText(html);
    // One button carrying the full remaining amount.
    expect(/Refund CAD 46\.80/.test(text)).toBe(true);
    // No mode buttons, badge, explainer box, breakdown or required reason in
    // the primary state — all of that lives behind "More options".
    expect(/Full refund|Partial refund|Connected · money moves|money moves|Reason \*|Already refunded/.test(text)).toBe(false);
    // The "More options" affordance exists.
    expect(/More options/.test(text)).toBe(true);
    // The path is complete as-is: no required field can disable anything.
    // (Attribute form — the Button's classes legitimately contain "disabled:…".)
    expect(html.includes('disabled=""')).toBe(false);
  });

  it('the primary confirm submits kind=full with no reason, and the server defaults the reason', async () => {
    const calls = [];
    const invoke = (fn, payload) => { calls.push({ fn, payload }); return Promise.resolve({ ok: true }); };
    await refundFromPanel(invoke, { action: 'refund', order_id: 'o_card', kind: 'full' });
    expect(calls[0].fn).toBe('manageOrderIssue');
    expect(calls[0].payload.kind).toBe('full');
    // No required reason — empty travels to the server default.
    expect(calls[0].payload.reason).toBe('');

    // The server default: a refund with no reason is recorded as
    // customer_requested instead of being rejected.
    // The refund maths lives in the shared action module (the dashboard
    // function and the POS till both call it), so that is where the default is
    // asserted — one implementation, guarded once.
    const serverSource = readFileSync('base44/shared/orderIssueActions.ts', 'utf8');
    expect(serverSource).toMatch(/refundReason = \(!reason \|\| !REFUND_REASONS\.includes\(reason\)\) \? 'customer_requested' : reason/);
    expect(serverSource).not.toMatch(/A valid refund reason is required/);
  });

  it('an already-fully-refunded order shows a closed state, not a submit that can only fail', () => {
    const html = renderToString(
      React.createElement(RefundSection, {
        order: { ...BASE, id: 'o_done', payment_method: 'cash', refund_total: 46.8 },
        vendor: VENDOR_SQUARE, currency: 'CAD', onAction: () => {}, pending: false,
      })
    );
    expect(/fully refunded/.test(asText(html))).toBe(true);
    expect(/Refund CAD/.test(asText(html))).toBe(false);
  });
});

describe('refund flow — both surfaces kick the cash drawer on a recorded cash refund', () => {
  it('the panel and the standalone dialog both read the server-reported destination', () => {
    const dialog = readFileSync('src/components/orders/OrderActionsDialog.jsx', 'utf8');
    const panel = readFileSync('src/pages/OrderManagement.jsx', 'utf8');
    for (const src of [dialog, panel]) {
      expect(src).toMatch(/data\?\.destination === 'cash'/);
      expect(src).toMatch(/kickAutoDrawer\('cash_refund'/);
    }
  });

  it('the outcome line is used verbatim by the confirmation content', () => {
    const line = refundOutcomeLine(resolveRefundOutcome(CASH_ORDER, VENDOR_SQUARE), 46.8, 'CAD');
    expect(line).toBe('You hand back CAD 46.80 in cash. This records it and adjusts your till.');
    const text = renderConfirm(CASH_ORDER);
    expect(text).toContain(line);
  });
});