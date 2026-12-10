// @vitest-environment jsdom
//
// The standalone Orders board (tablet / installed PWA) tested through its REAL
// call site — the card's own action buttons, never a helper in isolation:
//
//   1. The card shows the SAME payment state as everywhere else — the shared
//      workState helper (src/lib/paymentBadge.js). No second copy.
//   2. A 'failed' card charge can NOT be advanced with one press: the red
//      "Accept anyway" press only reveals the confirmation; the second press
//      calls onAcceptFailed (which acknowledges the order unpaid and then
//      advances via the canonical updateOrderStatus path). A normal order
//      still advances with one press through onAdvance.
//
// Removing the guard (rendering the plain one-press advance button for failed
// orders) makes the third test fail — that is the protection under test.

import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

import StandaloneOrderCard from '@/components/orders/standalone/StandaloneOrderCard';

const NOW = Date.now();

function makeOrder(overrides = {}) {
  return {
    id: 'o1',
    order_number: 'A100',
    customer_name: 'Ali',
    status: 'pending',
    order_type: 'delivery',
    delivery_type: 'delivery',
    created_date: new Date(NOW - 2 * 60000).toISOString(),
    total_amount: 12.5,
    payment_method: 'card',
    payment_status: 'paid',
    items: [{ quantity: 1, name: 'Burger' }],
    ...overrides,
  };
}

function renderCard(order, handlers = {}) {
  render(
    <StandaloneOrderCard
      order={order}
      currency="$"
      now={NOW}
      onAdvance={handlers.onAdvance || vi.fn()}
      onView={vi.fn()}
      onCancel={vi.fn()}
      onAcceptFailed={handlers.onAcceptFailed || vi.fn()}
    />
  );
}

describe('StandaloneOrderCard — failed-order accept guard', () => {
  afterEach(cleanup);

  it('a normal order advances with one press (unchanged flow)', () => {
    const onAdvance = vi.fn();
    renderCard(makeOrder(), { onAdvance });
    fireEvent.click(screen.getByText('Accept'));
    expect(onAdvance).toHaveBeenCalledWith(expect.objectContaining({ id: 'o1' }), 'confirmed');
  });

  it('shows the shared payment badge wording (same as every other surface)', () => {
    renderCard(makeOrder({ payment_status: 'failed' }));
    expect(screen.getByText('Payment failed')).toBeTruthy();
  });

  it('a failed order is NOT advanceable with one press — two-step confirmation', () => {
    const onAdvance = vi.fn();
    const onAcceptFailed = vi.fn();
    renderCard(makeOrder({ payment_status: 'failed' }), { onAdvance, onAcceptFailed });

    // The plain Accept button is gone; only the red "Accept anyway" gate.
    expect(screen.queryByText('Accept')).toBeNull();
    fireEvent.click(screen.getByText('Accept anyway'));
    // First press: no acknowledgement, no advance — just the confirm UI.
    expect(onAcceptFailed).not.toHaveBeenCalled();
    expect(onAdvance).not.toHaveBeenCalled();

    // Second press ("Accept anyway" inside the confirmation) is the deliberate one.
    fireEvent.click(screen.getByText('Accept anyway'));
    expect(onAcceptFailed).toHaveBeenCalledTimes(1);
    expect(onAcceptFailed).toHaveBeenCalledWith(expect.objectContaining({ id: 'o1' }), 'confirmed');
    expect(onAdvance).not.toHaveBeenCalled();
  });
});