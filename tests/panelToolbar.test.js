import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import PanelToolbar from '@/components/ops/panel/PanelToolbar';

// THE RULE: "Cancel order" is a VISIBLE action in the panel's toolbar — a
// plain outline button alongside History / Print, never a red card, never
// buried in the ⋯ overflow. It renders only when the order is actually
// cancellable. The ⋯ overflow still holds Report an issue.

const VENDOR = { vendor_currency: 'CAD' };
const order = (status) => ({
  id: 'o1',
  order_number: '1234',
  status,
  delivery_type: 'pickup',
  source: 'web_menu',
  payment_method: 'paypal',
  payment_status: 'pending',
  amount_paid: 0,
  total_amount: 12.15,
  subtotal: 12.15,
});

const render = (status, cancelAvailable = true) =>
  renderToString(
    React.createElement(PanelToolbar, {
      order: order(status),
      vendor: VENDOR,
      onIssueAction: () => {},
      cancelAvailable,
    })
  );

describe('PanelToolbar — Cancel order is a visible toolbar action', () => {
  it('shows Cancel order for a pending order', () => {
    const html = render('pending');
    expect(html).toContain('Cancel order');
    // Exactly once: the visible button — NOT a dropdown item.
    expect(html.split('Cancel order').length - 1).toBe(1);
  });

  it('shows Cancel order for a preparing order', () => {
    expect(render('preparing')).toContain('Cancel order');
  });

  it('shows Cancel order for an order awaiting a failed online payment', () => {
    expect(render('awaiting_payment')).toContain('Cancel order');
  });

  it('omits Cancel order entirely for a delivered order (refunded, never cancelled)', () => {
    expect(render('delivered', false)).not.toContain('Cancel order');
  });

  it('keeps the ⋯ overflow for Report an issue', () => {
    expect(render('pending')).toContain('More actions');
  });
});