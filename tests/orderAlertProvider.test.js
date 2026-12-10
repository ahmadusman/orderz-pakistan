// @vitest-environment jsdom
//
// OrderAlertProvider tests (Pass F). The rule: exercise the REAL path — the
// provider as it is mounted in the app shell — never a helper in isolation.
// The base44 Order subscription and the Web Audio alarm are mocked; the
// provider's detection, watermark, suppression and acknowledgement logic run
// for real.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  playOnce: vi.fn(() => true),
  unlock: vi.fn(() => true),
  isBlocked: vi.fn(() => false),
  orderSubscribe: null,
  orderSignal: vi.fn(async () => ({ data: { orders: [] } })),
}));

vi.mock('@/lib/orderAlarm', () => ({
  playOnce: mocks.playOnce,
  unlock: mocks.unlock,
  isBlocked: mocks.isBlocked,
  getSettings: vi.fn(() => ({ enabled: true, volume: 0.6, sound: 'chime', repeatInterval: 4, repeatUntilAck: true })),
  setSettings: vi.fn(),
  subscribeSettings: vi.fn(() => () => {}),
  DEFAULT_SETTINGS: { enabled: true, volume: 0.6, sound: 'chime', repeatInterval: 4, repeatUntilAck: true },
}));

vi.mock('@/api/base44Client', () => ({
  base44: {
    entities: {
      Order: {
        subscribe: (cb) => { mocks.orderSubscribe = cb; return () => {}; },
      },
    },
    functions: {
      invoke: mocks.orderSignal,
    },
  },
}));

vi.mock('@/lib/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'v1' }, isAuthenticated: true }),
}));

import OrderAlertProvider from '@/components/alerts/OrderAlertProvider';

const WATERMARK_KEY = 'orderAlertWatermark:v1';
const FUTURE = '2030-01-01T00:00:00.000Z';

const onlineOrder = (id, created = FUTURE) => ({
  id,
  vendor_id: 'v1',
  status: 'pending',
  created_date: created,
  source: 'web_menu',
  order_source: 'online',
  order_type: 'delivery',
});

// A sale rung up at the POS till: PAID, landing at 'confirmed' (never
// 'pending'), and flagged as a counter order.
const posSale = (id, created = FUTURE) => ({
  id,
  vendor_id: 'v1',
  status: 'confirmed',
  created_date: created,
  source: 'pos',
  order_source: 'counter',
  order_type: 'counter',
  payment_status: 'paid',
});

const fireCreate = (order) =>
  act(() => { mocks.orderSubscribe({ type: 'create', data: order }); });

// Navigate button used to prove the alert fires regardless of the active route.
function NavButton({ to, children }) {
  const navigate = useNavigate();
  return React.createElement(
    'button',
    { onClick: () => navigate(to) },
    children
  );
}

const renderProvider = (initial = '/counter') =>
  render(
    React.createElement(
      MemoryRouter,
      { initialEntries: [initial] },
      React.createElement(
        OrderAlertProvider,
        null,
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/counter',
            element: React.createElement(NavButton, { to: '/kitchen' }, 'Go to kitchen'),
          }),
          React.createElement(Route, { path: '/kitchen', element: React.createElement('div', null, 'Kitchen') }),
          React.createElement(Route, { path: '/money', element: React.createElement('div', null, 'Money') })
        )
      )
    )
  );

beforeEach(() => {
  localStorage.clear();
  mocks.playOnce.mockClear();
  mocks.orderSubscribe = null;
  mocks.orderSignal.mockClear();
  mocks.orderSignal.mockImplementation(async () => ({ data: { orders: [] } }));
});

// The poll fetches the minimal projection through orderAlertSignal, so tests
// that want a detection tick to surface an order supply projected records.
const signalOrder = (id) => ({
  id,
  created_date: '2030-01-01T00:00:00.000Z',
  status: 'pending',
  source: 'web_menu',
  order_type: 'delivery',
});

afterEach(cleanup);

describe('OrderAlertProvider — app-level new-order alert', () => {
  it('a. is mounted in the vendor shell ABOVE the router outlet in src/App.jsx', () => {
    const src = readFileSync(resolve(process.cwd(), 'src', 'App.jsx'), 'utf8');
    expect(src).toMatch(/<OrderAlertProvider>\s*<Routes>/);
    expect(src).toMatch(/<\/Routes>\s*<\/OrderAlertProvider>/);
  });

  it('b. fires for a new order regardless of which route is active', async () => {
    renderProvider('/counter');
    await act(async () => {}); // flush the initial poll

    // On /counter:
    fireCreate(onlineOrder('o1'));
    expect(screen.getByTestId('new-order-alert')).toBeTruthy();
    expect(screen.getByText('1 new order')).toBeTruthy();
    expect(mocks.playOnce).toHaveBeenCalled();

    // Navigate to /kitchen — the provider survives; another order still fires.
    fireEvent.click(screen.getByText('Go to kitchen'));
    await act(async () => {});
    fireCreate(onlineOrder('o2', '2030-01-01T00:00:01.000Z'));
    expect(screen.getByText('2 new orders')).toBeTruthy();
    expect(mocks.playOnce.mock.calls.length).toBeGreaterThanOrEqual(2);

    // Acknowledge stops the alert affordance.
    fireEvent.click(screen.getByTestId('acknowledge-orders'));
    expect(screen.queryByTestId('new-order-alert')).toBeNull();
  });

  it('c. does not re-trigger an order that already existed before a reload', async () => {
    // Simulate the watermark persisted by the previous session: every order
    // the vendor has already heard about is at or below it.
    localStorage.setItem(WATERMARK_KEY, '2099-01-01T00:00:00.000Z');
    renderProvider('/counter');
    await act(async () => {});

    fireCreate(onlineOrder('o1', '2026-09-30T10:00:00.000Z'));
    expect(screen.queryByTestId('new-order-alert')).toBeNull();
    expect(mocks.playOnce).not.toHaveBeenCalled();
    // The watermark must not regress to the stale order's date.
    expect(localStorage.getItem(WATERMARK_KEY)).toBe('2099-01-01T00:00:00.000Z');
  });

  it('d. a paid POS sale rings on Order Management but never on the till itself', async () => {
    // On the till (/StandardPOS) the cashier just rang it up — stay silent.
    const till = renderProvider('/StandardPOS');
    await act(async () => {});
    fireCreate(posSale('p1'));
    expect(till.queryByTestId('new-order-alert')).toBeNull();
    expect(mocks.playOnce).not.toHaveBeenCalled();
    till.unmount();

    // On any other screen nobody has seen that sale yet — it must ring.
    renderProvider('/counter');
    await act(async () => {});
    fireCreate(posSale('p2', '2030-01-01T00:00:02.000Z'));
    expect(screen.getByTestId('new-order-alert')).toBeTruthy();
    expect(mocks.playOnce).toHaveBeenCalled();
  });

  it('e. the fallback poll fetches the minimal projection, never full orders', async () => {
    mocks.orderSignal.mockImplementation(async () => ({
      data: { orders: [signalOrder('o1')] },
    }));
    renderProvider('/counter');
    await act(async () => {}); // flush the initial poll

    expect(mocks.orderSignal).toHaveBeenCalledWith('orderAlertSignal', {});
    expect(screen.getByTestId('new-order-alert')).toBeTruthy();
    // The full-order query is gone from the detection path entirely.
    expect(mocks.orderFilter).toBeUndefined();
  });

  it('f2. keeps ringing continuously until the order is acted on — no time cap', async () => {
    vi.useFakeTimers();
    try {
      renderProvider('/counter');
      await act(async () => {}); // initial poll
      expect(mocks.playOnce).not.toHaveBeenCalled();

      fireCreate(onlineOrder('o1'));
      expect(mocks.playOnce).toHaveBeenCalledTimes(1); // the initial beep

      // With repeatInterval 4s and no cap, the alarm re-beeps every 4s —
      // still ringing well past the old 10-minute ceiling.
      await act(async () => { await vi.advanceTimersByTimeAsync(12000); });
      expect(mocks.playOnce.mock.calls.length).toBeGreaterThanOrEqual(4);
      await act(async () => { await vi.advanceTimersByTimeAsync(600 * 1000); });
      expect(mocks.playOnce.mock.calls.length).toBeGreaterThanOrEqual(100);

      // Accepting the order (status change) silences it.
      await act(() => { mocks.orderSubscribe({ type: 'update', data: { ...onlineOrder('o1'), status: 'confirmed' } }); });
      const callsAtAck = mocks.playOnce.mock.calls.length;
      await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
      expect(mocks.playOnce.mock.calls.length).toBe(callsAtAck);
    } finally {
      vi.useRealTimers();
    }
  });

  it('f. the poll stands down while the realtime channel is alive', async () => {
    vi.useFakeTimers();
    try {
      renderProvider('/counter');
      await act(async () => {}); // initial poll
      expect(mocks.orderSignal).toHaveBeenCalledTimes(1);

      // Realtime event proves the channel is alive…
      fireCreate(onlineOrder('o1'));
      // …so the next poll tick does zero query work (within the aliveness
      // window). 30s of channel silence later, the fallback resumes.
      await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
      expect(mocks.orderSignal).toHaveBeenCalledTimes(1);
      await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
      expect(mocks.orderSignal).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

// Customer surfaces: the alert must be FULLY exempt there — no sound chip,
// no enable prompt, no alert pill, no detection (poll or realtime alarm).
// Runs through the provider as it is mounted in the app shell.
describe('OrderAlertProvider customer surfaces', () => {
  it('g. shows no alert chrome and never detects or rings on /AppMenu', async () => {
    vi.useFakeTimers();
    try {
      const { queryByTestId } = render(
        React.createElement(
          MemoryRouter,
          { initialEntries: ['/AppMenu'] },
          React.createElement(
            OrderAlertProvider,
            null,
            React.createElement(
              Routes,
              null,
              React.createElement(Route, { path: '/AppMenu', element: React.createElement('div', null, 'Menu') }),
              React.createElement(Route, { path: '/kitchen', element: React.createElement('div', null, 'Kitchen') })
            )
          )
        )
      );
      expect(queryByTestId('sound-indicator')).toBeNull();
      expect(queryByTestId('audio-unlock-banner')).toBeNull();
      expect(queryByTestId('new-order-alert')).toBeNull();

      // Detection off: no poll ticks…
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      expect(mocks.orderSignal).not.toHaveBeenCalled();
      // …the realtime subscription was never opened…
      expect(mocks.orderSubscribe).toBeNull();
      // …and a new order for this vendor never rings the alarm.
      expect(mocks.playOnce).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('h. stays exempt on /CustomerMenu — the PWA start URL the customer app installs from', async () => {
    vi.useFakeTimers();
    try {
      const { queryByTestId } = render(
        React.createElement(
          MemoryRouter,
          { initialEntries: ['/CustomerMenu'] },
          React.createElement(
            OrderAlertProvider,
            null,
            React.createElement(
              Routes,
              null,
              React.createElement(Route, { path: '/CustomerMenu', element: React.createElement('div', null, 'Menu') }),
              React.createElement(Route, { path: '/kitchen', element: React.createElement('div', null, 'Kitchen') })
            )
          )
        )
      );
      expect(queryByTestId('sound-indicator')).toBeNull();
      expect(queryByTestId('audio-unlock-banner')).toBeNull();
      expect(queryByTestId('new-order-alert')).toBeNull();
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      expect(mocks.orderSignal).not.toHaveBeenCalled();
      expect(mocks.orderSubscribe).toBeNull();
      expect(mocks.playOnce).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});