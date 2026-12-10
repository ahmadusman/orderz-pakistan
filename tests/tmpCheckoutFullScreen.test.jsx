// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';

vi.mock('@/api/base44Client', () => ({
  base44: {
    auth: { me: async () => null },
    entities: {},
    functions: { invoke: async () => ({ data: {} }) },
    integrations: { Core: {} },
  },
}));

vi.mock('@/components/checkout/DeliveryMap', () => ({ default: () => <div /> }));
vi.mock('@/components/checkout/VendorSquareCheckout', () => ({ default: () => <div /> }));

import CustomerCheckoutDialog from '@/components/checkout/CustomerCheckoutDialog';

const profile = {
  vendor_store_name: 'Test',
  vendor_payment_methods: { cash_on_delivery: { enabled: true } },
};

describe('checkout renders full screen content', () => {
  afterEach(cleanup);

  it('renders header and body', () => {
    render(
      <CustomerCheckoutDialog
        open
        onOpenChange={() => {}}
        cart={[{ id: 'a', name: 'Burger', quantity: 1, price: 10, total: 10 }]}
        updateQuantity={() => {}}
        removeFromCart={() => {}}
        orderForm={{ customer_name: '', customer_phone: '', delivery_type: 'pickup', payment_method: 'cash' }}
        setOrderForm={() => {}}
        currentUser={null}
        profile={profile}
        currency="$"
        vendorId="v1"
        isWithinDeliveryZone
        distanceFromRestaurant={1}
        customerLocation={null}
        handleGetLocation={() => {}}
        gettingLocation={false}
        isStoreOpen
        ordersPaused={false}
        pauseTimeRemaining={0}
        couponCode=""
        setCouponCode={() => {}}
        appliedCoupon={null}
        setAppliedCoupon={() => {}}
        calculateSubtotal={() => 10}
        calculateDiscount={() => 0}
        calculateDeliveryFee={() => 0}
        calculateTax={() => 0}
        calculateOtherFees={() => 0}
        calculateTotal={() => 10}
        validate={() => ({ ok: true })}
        onPlaceOrder={() => {}}
      />
    );
    expect(screen.getByText('Checkout')).toBeTruthy();
    expect(screen.getByText('Your Order')).toBeTruthy();
    const btn = screen.getByRole('button', { name: /close checkout/i });
    const content = btn.closest('[data-state]');
    // eslint-disable-next-line no-console
    console.log('CONTENT STYLE:', content?.getAttribute('style'));
    expect(content).toBeTruthy();
  });
});