// @vitest-environment jsdom
//
// Square card-form lifecycle, tested through its REAL call sites — never a
// helper in isolation:
//   1. src/components/checkout/VendorSquareCheckout.jsx — the component that
//      actually calls payments.card() / card.attach() (mounted by
//      CustomerCheckoutDialog when the customer picks "Credit / Debit Card
//      (Square)").
//   2. src/components/checkout/CustomerCheckoutDialog.jsx — the surface that
//      owns the Place Order button and must keep it disabled while the card
//      form is loading or failed.
//
// Rules under test:
//   - card.attach() only ever receives a LIVE DOM node (Square throws
//     "The value null is not a valid element type or selector" otherwise).
//   - switching away and back attaches a FRESH form (destroy on unmount).
//   - a customer NEVER sees an SDK error — one plain friendly message.
//   - Place Order is disabled while the card form is not ready.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { createRef } from 'react';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock('@/api/base44Client', () => ({
  base44: {
    functions: { invoke: mocks.invoke },
    entities: { Order: { filter: vi.fn(async () => []) } },
  },
}));

import VendorSquareCheckout from '@/components/checkout/VendorSquareCheckout';
import CustomerCheckoutDialog from '@/components/checkout/CustomerCheckoutDialog';

const CARD_UNAVAILABLE = "Card payment isn't available right now — please choose another payment method.";

// ── Square Web Payments SDK stub ──────────────────────────────────────────
// Reproduces the SDK's real contract: attach() throws on anything that is not
// a DIV/SPAN element, and throws on a SECOND attach of an already-attached
// card.
const sdk = { cards: [], mode: 'ok' }; // mode: 'ok' | 'card_fail' | 'attach_fail'

function makeCard() {
  const card = {
    attachTarget: null,
    destroyed: false,
    async attach(el) {
      if (card.attachTarget) throw new Error('already attached');
      if (!el || !(el instanceof window.HTMLDivElement)) {
        throw new Error('The value null is not a valid element type or selector. Only valid elements or selectors referring to DIV, SPAN elements are allowed.');
      }
      card.attachTarget = el;
    },
    addEventListener() {},
    async tokenize() { return { status: 'OK', token: 'cnon:test-token' }; },
    destroy() { card.destroyed = true; card.attachTarget = null; },
  };
  return card;
}

function installSquare() {
  window.Square = {
    payments: () => ({
      paymentRequest: () => ({ update: vi.fn() }),
      card: async () => {
        if (sdk.mode === 'card_fail') throw new Error('SDK failed to initialise');
        const card = makeCard();
        if (sdk.mode === 'attach_fail') {
          card.attach = async () => {
            throw new Error('The value null is not a valid element type or selector.');
          };
        }
        sdk.cards.push(card);
        return card;
      },
      googlePay: async () => { throw new Error('unsupported'); },
      applePay: async () => { throw new Error('unsupported'); },
    }),
  };
}

beforeEach(() => {
  sdk.cards = [];
  sdk.mode = 'ok';
  installSquare();
  mocks.invoke.mockImplementation(async (name, payload) => {
    if (name === 'squareCheckout' && payload?.action === 'config') {
      return { data: { square_available: true, application_id: 'app-id', location_id: 'LOC_1', environment: 'production' } };
    }
    if (name === 'squareCheckout' && payload?.action === 'charge') {
      return { data: { ok: true, order: { id: payload.order_id }, square_payment_id: 'pay_1' } };
    }
    return { data: {} };
  });
});

afterEach(cleanup);

// A stand-in for the parent's conditional mount: exactly the pattern
// CustomerCheckoutDialog uses ({ payment_method === 'square' && <widget/> }).
function SquareSurface({ method, widgetRef, onReadyChange }) {
  return method === 'square'
    ? <VendorSquareCheckout ref={widgetRef} vendorId="v1" currency="CAD" amount={10} onWalletToken={() => {}} onReadyChange={onReadyChange} />
    : <div data-testid="other-method">Cash selected</div>;
}

describe('VendorSquareCheckout card form lifecycle (widget call site)', () => {
  it('attaches the card form to a LIVE DOM node and becomes ready', async () => {
    const widgetRef = createRef();
    render(<VendorSquareCheckout ref={widgetRef} vendorId="v1" currency="CAD" amount={10} />);

    await waitFor(() => expect(sdk.cards[0]).toBeTruthy());
    // attach() must have received an element that is IN the rendered DOM —
    // not null, not detached.
    await waitFor(() => {
      expect(sdk.cards[0].attachTarget).toBeInstanceOf(window.HTMLDivElement);
      expect(sdk.cards[0].attachTarget.isConnected).toBe(true);
    });
    // Ready state: the loading indicator is gone and confirmPayment is armed.
    await waitFor(() => expect(screen.queryByText(/Loading secure card payment/)).toBeNull());
    const res = await widgetRef.current.confirmPayment('order_1');
    expect(res.success).toBe(true);
    // The charge went to the server with the tokenised card, never an amount.
    expect(mocks.invoke).toHaveBeenCalledWith('squareCheckout', expect.objectContaining({ action: 'charge', token: 'cnon:test-token' }));
  });

  it('switches away and back: destroys the card, then attaches a FRESH form both times', async () => {
    const widgetRef = createRef();
    const { rerender } = render(<SquareSurface method="square" widgetRef={widgetRef} />);
    await waitFor(() => {
      expect(sdk.cards[0]?.attachTarget).toBeInstanceOf(window.HTMLDivElement);
    });

    // Switch to cash — the widget unmounts and must DESTROY its card.
    rerender(<SquareSurface method="cash" widgetRef={widgetRef} />);
    await waitFor(() => expect(sdk.cards[0].destroyed).toBe(true));
    expect(screen.getByTestId('other-method')).toBeTruthy();

    // Switch back to Square — a NEW card must attach to a live node again.
    rerender(<SquareSurface method="square" widgetRef={widgetRef} />);
    await waitFor(() => expect(sdk.cards[1]).toBeTruthy());
    await waitFor(() => {
      expect(sdk.cards[1].attachTarget).toBeInstanceOf(window.HTMLDivElement);
      expect(sdk.cards[1].attachTarget.isConnected).toBe(true);
    });
    expect(sdk.cards[1].destroyed).toBe(false);
  });

  it('shows the friendly message (never an SDK error) and reports NOT ready when the form fails', async () => {
    sdk.mode = 'card_fail';
    const widgetRef = createRef();
    const readyChanges = [];
    render(
      <VendorSquareCheckout
        ref={widgetRef} vendorId="v1" currency="CAD" amount={10}
        onReadyChange={(v) => readyChanges.push(v)}
      />
    );

    // The customer sees ONLY the plain message — never 'SDK failed to
    // initialise' or any raw SDK text.
    expect(await screen.findByText(CARD_UNAVAILABLE)).toBeTruthy();
    expect(screen.queryByText(/SDK failed/i)).toBeNull();
    expect(readyChanges).not.toContain(true);

    // Confirming payment is refused — nothing can be submitted.
    const res = await widgetRef.current.confirmPayment('order_1');
    expect(res.success).toBe(false);
    expect(res.error).toBe(CARD_UNAVAILABLE);
  });

  it('shows the friendly message when attach itself throws (the original bug)', async () => {
    sdk.mode = 'attach_fail';
    const widgetRef = createRef();
    render(<VendorSquareCheckout ref={widgetRef} vendorId="v1" currency="CAD" amount={10} />);
    expect(await screen.findByText(CARD_UNAVAILABLE)).toBeTruthy();
    const res = await widgetRef.current.confirmPayment('order_1');
    expect(res.success).toBe(false);
    expect(res.error).toBe(CARD_UNAVAILABLE);
  });

  it('a failed charge shows a plain message; raw server text never reaches the customer', async () => {
    const widgetRef = createRef();
    render(<VendorSquareCheckout ref={widgetRef} vendorId="v1" currency="CAD" amount={10} />);
    await waitFor(() => expect(sdk.cards[0]?.attachTarget).toBeTruthy());

    mocks.invoke.mockImplementation(async (name, payload) => {
      if (name === 'squareCheckout' && payload?.action === 'charge') {
        return { data: { ok: false, error: 'GENERIC_INTERNAL raw Square trace 0x8f2' } };
      }
      return { data: {} };
    });
    const res = await widgetRef.current.confirmPayment('order_1');
    expect(res.success).toBe(false);
    expect(res.error).toBe('Payment failed. Please check your card or try another payment method.');
    // The server-authored plain messages still pass through.
    mocks.invoke.mockImplementation(async (name, payload) => {
      if (name === 'squareCheckout' && payload?.action === 'charge') {
        return { data: { ok: false, error: 'Card payments are not available for this store' } };
      }
      return { data: {} };
    });
    const res2 = await widgetRef.current.confirmPayment('order_1');
    expect(res2.error).toBe('Card payments are not available for this store');
  });
});

// ── CustomerCheckoutDialog (the REAL Place Order gating) ──────────────────
function dialogProps(over = {}) {
  return {
    open: true, onOpenChange: vi.fn(),
    cart: [{ id: 'i1', name: 'Burger', quantity: 1, price: 10, total: 10, addons: [], customizations: [] }],
    updateQuantity: vi.fn(), removeFromCart: vi.fn(),
    orderForm: {
      payment_method: 'square', order_type: 'pickup', customer_name: '', customer_phone: '',
      customer_address: '', notes: '', is_scheduled: false, scheduled_for: null, pickup_time: null,
    },
    setOrderForm: vi.fn(),
    currentUser: null,
    profile: {
      vendor_payment_methods: { square: { enabled: true } },
      design_config: {}, vendor_operating_hours: {}, vendor_order_types: ['pickup', 'delivery'],
    },
    currency: 'CAD', vendorId: 'v1', tableId: null,
    isWithinDeliveryZone: true, distanceFromRestaurant: 0, customerLocation: null,
    handleGetLocation: vi.fn(), gettingLocation: false,
    isStoreOpen: true, ordersPaused: false, pauseTimeRemaining: 0,
    couponCode: '', setCouponCode: vi.fn(), appliedCoupon: null, setAppliedCoupon: vi.fn(), applyCoupon: vi.fn(),
    calculateDiscount: () => 0, calculateSubtotal: () => 10, calculateDeliveryFee: () => 0, calculateTax: () => 0,
    calculateOtherFees: () => 0, calculateTotal: () => 10,
    validate: () => ({}), onPlaceOrder: vi.fn(), isPlacingOrder: false,
    onCreatePendingOrder: vi.fn(async () => ({ id: 'o1' })), onOrderComplete: vi.fn(),
    ...over,
  };
}

describe('CustomerCheckoutDialog gating (dialog call site)', () => {
  it('enables Place Order only once the Square card form is ready', async () => {
    render(<CustomerCheckoutDialog {...dialogProps()} />);
    const btn = () => screen.getByRole('button', { name: /Place Order/ });
    // While the card form is loading, the button IS disabled.
    expect(btn().hasAttribute('disabled')).toBe(true);
    // Once the form has attached, the button becomes enabled.
    await waitFor(() => expect(sdk.cards[0]?.attachTarget).toBeInstanceOf(window.HTMLDivElement));
    await waitFor(() => expect(btn().hasAttribute('disabled')).toBe(false));
  });

  it('with the SDK forced to fail: friendly message shows and the order CANNOT be submitted', async () => {
    sdk.mode = 'card_fail';
    const props = dialogProps();
    render(<CustomerCheckoutDialog {...props} />);

    expect(await screen.findByText(CARD_UNAVAILABLE)).toBeTruthy();
    const btn = screen.getByRole('button', { name: /Place Order/ });
    expect(btn.hasAttribute('disabled')).toBe(true);
    fireEvent.click(btn);
    await Promise.resolve();
    expect(props.onCreatePendingOrder).not.toHaveBeenCalled();
    expect(props.onOrderComplete).not.toHaveBeenCalled();
  });
});