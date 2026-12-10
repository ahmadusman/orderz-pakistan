// @vitest-environment jsdom
//
// The dashboard Live Orders strip (the surface where the vendor actually
// accepts orders) tested through its REAL call site — the component's own
// action buttons, never a helper in isolation:
//
//   1. Every row shows the SAME payment state as Order Management — the shared
//      paymentBadge helper (src/lib/paymentBadge.js). No second copy.
//   2. A 'failed' card charge can NOT be accepted with one press: the red
//      "Accept anyway" press only reveals the confirmation; the second press
//      calls onAcceptFailed (which acknowledges the order unpaid and then
//      accepts it via updateOrderStatus). A normal (paid/cash) order still
//      accepts with one press through onStatusChange.
//
// Removing the guard (rendering the plain one-press Accept button for failed
// orders) makes the second test fail — that is the protection under test.

import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('@/api/base44Client', () => ({
  base44: {
    entities: { Order: { filter: vi.fn(async () => []), update: vi.fn(async () => ({})) } },
  },
}));

import LiveOrdersStrip from '@/components/dashboard/LiveOrdersStrip';

const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * 60000).toISOString();

function makeOrder(overrides = {}) {
  return {
    id: 'o1',
    order_number: 'A100',
    customer_name: 'Ali',
    status: 'pending',
    order_type: 'delivery',
    created_date: minsAgo(2),
    total_amount: 12.5,
    payment_method: 'card',
    payment_status: 'paid',
    items: [{ quantity: 1, name: 'Burger' }],
    ...overrides,
  };
}

function renderStrip(order, handlers = {}) {
  render(
    <LiveOrdersStrip
      orders={[order]}
      isLoading={false}
      currency="$"
      onStatusChange={handlers.onStatusChange || vi.fn()}
      onOpenOrder={vi.fn()}
      status="connected"
      isNewOrder={() => false}
      onAcknowledge={() => {}}
      newCount={0}
      onCancelOrder={vi.fn()}
      onAcceptFailed={handlers.onAcceptFailed || vi.fn()}
    />
  );
}

describe('LiveOrdersStrip — shared payment state', () => {
  afterEach(cleanup);

  it('renders the shared paymentBadge label on every row (Paid)', () => {
    renderStrip(makeOrder());
    expect(screen.getByText('Paid')).toBeTruthy();
  });

  it('renders Awaiting cash for an unpaid cash order, never as a failure', () => {
    renderStrip(makeOrder({ payment_method: 'cash', payment_status: 'pending' }));
    expect(screen.getByText('Awaiting cash')).toBeTruthy();
  });

  it('flags a failed charge in red copy exactly as Order Management words it', () => {
    renderStrip(makeOrder({ payment_status: 'failed' }));
    expect(screen.getByText('Payment failed')).toBeTruthy();
  });
});

describe('LiveOrdersStrip — failed-order accept guard', () => {
  afterEach(cleanup);

  it('a normal order is accepted with one press (unchanged flow)', () => {
    const onStatusChange = vi.fn();
    renderStrip(makeOrder(), { onStatusChange });
    fireEvent.click(screen.getByText('Accept'));
    expect(onStatusChange).toHaveBeenCalledWith({ id: 'o1', status: 'confirmed', from: 'pending' });
  });

  it('a failed order is NOT acceptable with one press — two-step confirmation', () => {
    const onStatusChange = vi.fn();
    const onAcceptFailed = vi.fn();
    renderStrip(makeOrder({ payment_status: 'failed' }), { onStatusChange, onAcceptFailed });

    // The plain Accept button is gone; only the red "Accept anyway" gate.
    expect(screen.queryByText('Accept')).toBeNull();
    fireEvent.click(screen.getByText('Accept anyway'));
    // First press: no acknowledgement, no status change — just the confirm UI.
    expect(onAcceptFailed).not.toHaveBeenCalled();
    expect(onStatusChange).not.toHaveBeenCalled();

    // Second press ("Accept anyway" inside the confirmation) is the deliberate one.
    fireEvent.click(screen.getByText('Accept anyway'));
    expect(onAcceptFailed).toHaveBeenCalledTimes(1);
    expect(onAcceptFailed).toHaveBeenCalledWith(expect.objectContaining({ id: 'o1' }), 'confirmed');
    expect(onStatusChange).not.toHaveBeenCalled();
  });
});