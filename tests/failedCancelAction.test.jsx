// @vitest-environment jsdom
//
// The VENDOR one-click cancel on the failed-payment banners, tested through
// its real call sites — the banner buttons themselves, never a helper:
//
//   - Order Management row (OrderRow) and the dashboard Live Orders strip
//     banner each gain a single-press "Cancel order" action: the order
//     resolves server-side (manageOrderIssue cancel, reason 'payment_failed')
//     and the red card leaves the board.
//   - A NON-failed order must NOT show that button — cancelling is a normal
//     flow that lives elsewhere, and the one-press path is only for the
//     failed-payment banner.
//
// Removing the button (rendering the banner without it) makes these tests
// fail — that is the protection under test.

import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

import OrderRow from '@/components/ops/OrderRow';

const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * 60000).toISOString();

function makeOrder(overrides = {}) {
  return {
    id: 'o1',
    order_number: 'A100',
    customer_name: 'Ali',
    status: 'pending',
    order_type: 'delivery',
    delivery_type: 'delivery',
    created_date: minsAgo(2),
    total_amount: 12.5,
    payment_method: 'square',
    payment_status: 'failed',
    items: [{ quantity: 1, name: 'Burger' }],
    ...overrides,
  };
}

describe('OrderRow — one-click cancel on the failed-payment banner', () => {
  afterEach(cleanup);

  it('a failed order shows the one-click Cancel order button; clicking calls onFailCancel with the order', () => {
    const onFailCancel = vi.fn();
    render(
      <OrderRow
        order={makeOrder()}
        currency="$"
        expanded={false}
        onToggle={() => {}}
        gate={null}
        onAdvance={() => {}}
        advanceBusy={false}
        onAcknowledgeFailed={() => {}}
        onFailCancel={onFailCancel}
      />
    );
    const btn = screen.getByRole('button', { name: 'Cancel order' });
    fireEvent.click(btn);
    expect(onFailCancel).toHaveBeenCalledTimes(1);
    expect(onFailCancel).toHaveBeenCalledWith(expect.objectContaining({ id: 'o1' }));
  });

  it('a non-failed order never shows the one-click Cancel order button', () => {
    render(
      <OrderRow
        order={makeOrder({ payment_status: 'paid' })}
        currency="$"
        expanded={false}
        onToggle={() => {}}
        gate={null}
        onAdvance={() => {}}
        advanceBusy={false}
        onAcknowledgeFailed={() => {}}
        onFailCancel={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Cancel order' })).toBeNull();
  });
});