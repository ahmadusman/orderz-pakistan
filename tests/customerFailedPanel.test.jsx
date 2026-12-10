// @vitest-environment jsdom
//
// The CUSTOMER-facing failed-payment panel (order history). A failed card
// charge must read as a failure to the customer — never as a confirmation —
// and the panel is the customer's end of the resolution loop: one press of
// "Cancel this order" resolves the order server-side and the red card leaves
// the vendor's board without staff touching anything.
//
// The panel only ever renders for a genuinely failed, unpaid order (the page
// gates it), but the component's own copy is pinned here: declined, no money
// taken, cancel offered.

import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

import CustomerFailedPaymentPanel from '@/components/orders/CustomerFailedPaymentPanel';

const failedOrder = {
  id: 'o1',
  order_number: 'A100',
  status: 'pending',
  payment_status: 'failed',
  total_amount: 12.5,
};

describe('CustomerFailedPaymentPanel — the customer sees the failure, not a confirmation', () => {
  afterEach(cleanup);

  it('states the card was declined and no money was taken', () => {
    render(<CustomerFailedPaymentPanel order={failedOrder} onCancel={vi.fn()} cancelling={false} />);
    expect(screen.getByText(/Payment failed/)).toBeTruthy();
    expect(screen.getByText(/no money was taken|No money was taken/i)).toBeTruthy();
  });

  it('offers one-press Cancel this order and routes it through the caller', () => {
    const onCancel = vi.fn();
    render(<CustomerFailedPaymentPanel order={failedOrder} onCancel={onCancel} cancelling={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel this order' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('disables the cancel press while the request is in flight', () => {
    render(<CustomerFailedPaymentPanel order={failedOrder} onCancel={vi.fn()} cancelling={true} />);
    expect(screen.getByRole('button', { name: 'Cancelling…' }).disabled).toBe(true);
  });
});