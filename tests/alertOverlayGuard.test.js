// @vitest-environment jsdom
//
// Guard test — the rule is ONE, and it covers ALL THREE alert elements
// (the sound pill, the enable-sound prompt and the new-order banner):
//
//   No alert/sound element may catch pointer events outside its own visible
//   interactive controls, and none may sit over POS operator controls.
//
// It is satisfied two ways:
//   • On non-operator routes: every floating element must live inside a
//     pointer-events-none container whose only pointer-events-auto parts are
//     its interactive controls (buttons). Padded/transparent areas pass
//     taps through.
//   • On the POS route: RELOCATION, not exemption — the provider renders no
//     floating UI and the three elements move in-flow into the POS's own
//     chrome (POSSoundChip), where they occupy layout space and cannot
//     overlap the search bar or table selector at any width.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  playOnce: vi.fn(() => true),
  unlock: vi.fn(() => true),
  isBlocked: vi.fn(() => false),
  orderSignal: vi.fn(async () => ({ data: { orders: [] } })),
}));

vi.mock('@/lib/orderAlarm', () => ({
  playOnce: mocks.playOnce,
  unlock: mocks.unlock,
  isBlocked: mocks.isBlocked,
  getSettings: vi.fn(() => ({ enabled: true, volume: 0.6, sound: 'chime', repeatInterval: 4, repeatUntilAck: true })),
  setSettings: vi.fn(),
  subscribeSettings: vi.fn(() => () => {}),
}));

vi.mock('@/api/base44Client', () => ({
  base44: {
    entities: {
      Order: {
        subscribe: () => () => {},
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
import POSSoundChip from '@/components/alerts/POSSoundChip';

// A projected pending order the fallback poll can surface, so the new-order
// banner (floating on non-operator routes, in-flow chip on POS) is present.
const signalOrder = (id) => ({
  id,
  created_date: '2030-01-01T00:00:00.000Z',
  status: 'pending',
  source: 'web_menu',
  order_type: 'delivery',
});

const harness = (path) =>
  render(
    React.createElement(
      MemoryRouter,
      { initialEntries: [path] },
      React.createElement(
        OrderAlertProvider,
        null,
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/StandardPOS',
            element: React.createElement(
              'div',
              { 'data-testid': 'pos-screen' },
              'POS',
              React.createElement(POSSoundChip)
            ),
          }),
          React.createElement(Route, { path: '/VendorDashboard', element: React.createElement('div', { 'data-testid': 'dash-screen' }, 'Dash') }),
          React.createElement(Route, { path: '*', element: React.createElement('div', { 'data-testid': 'other-screen' }, 'Other') })
        )
      )
    )
  );

describe('no alert/sound element catches taps outside its controls', () => {
  beforeEach(() => {
    mocks.isBlocked.mockReturnValue(false);
    mocks.orderSignal.mockImplementation(async () => ({ data: { orders: [] } }));
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.useRealTimers();
  });

  it('POS route: provider renders zero floating overlays — relocation, not exemption', async () => {
    let h;
    await act(async () => { h = harness('/StandardPOS'); });
    // No app-level FLOATING element of any kind.
    expect(h.queryByTestId('sound-indicator')).toBeNull();
    // The POS screen rendered fine underneath.
    expect(h.getByTestId('pos-screen')).toBeTruthy();
  });

  it('POS route: all THREE elements are present, in-flow inside the POS chrome', async () => {
    mocks.isBlocked.mockReturnValue(true); // audio locked → unlock prompt shows
    mocks.orderSignal.mockImplementation(async () => ({ data: { orders: [signalOrder('o1')] } }));
    let h;
    await act(async () => { h = harness('/StandardPOS'); });
    await act(async () => {});

    // 1. Sound pill
    expect(h.getByTestId('sound-toggle')).toBeTruthy();
    expect(h.getByTestId('test-sound')).toBeTruthy();
    // 2. Enable-sound prompt
    const unlock = h.getByTestId('audio-unlock-banner');
    // 3. New-order banner
    const banner = h.getByTestId('new-order-alert');
    expect(banner.textContent).toContain('1 new order');

    // In-flow: none of them is position-fixed or position-absolute, and each
    // lives inside the POS screen's own DOM (the chrome row), so they occupy
    // layout space and cannot overlap the search bar or table selector.
    [unlock, banner, h.getByTestId('sound-toggle')].forEach((el) => {
      expect(el.className).not.toContain('fixed');
      expect(el.className).not.toContain('absolute');
      expect(el.closest('[data-testid="pos-screen"]')).toBeTruthy();
    });
  });

  it('POS route: sound still fires for a new online order', async () => {
    mocks.orderSignal.mockImplementation(async () => ({ data: { orders: [signalOrder('o1')] } }));
    let h;
    await act(async () => { h = harness('/StandardPOS'); });
    await act(async () => {});
    expect(mocks.playOnce).toHaveBeenCalled();
    expect(h.getByTestId('new-order-alert')).toBeTruthy();
  });

  it('non-operator routes: BOTH floating clusters are pointer-events-none, every button auto', async () => {
    mocks.isBlocked.mockReturnValue(true); // unlock prompt visible too
    mocks.orderSignal.mockImplementation(async () => ({ data: { orders: [signalOrder('o1')] } }));
    let h;
    await act(async () => { h = harness('/VendorDashboard'); });
    await act(async () => {});

    const clusters = [h.getByTestId('sound-indicator'), h.getByTestId('new-order-alert')];
    clusters.forEach((container) => {
      // The CONTAINER never catches taps — only its buttons do.
      expect(container.className).toContain('pointer-events-none');
      container.querySelectorAll('button').forEach((btn) => {
        expect(btn.className).toContain('pointer-events-auto');
      });
    });
    // The enable-sound prompt lives INSIDE the sound pill cluster.
    expect(h.getByTestId('audio-unlock-banner').closest('[data-testid="sound-indicator"]')).toBeTruthy();
    // The new-order banner is its own contained cluster with its acknowledge control.
    expect(h.getByTestId('acknowledge-orders')).toBeTruthy();
  });

  it('source guard: EVERY fixed alert element is one of the two contained clusters', () => {
    // No carve-outs. The provider may render exactly two position-fixed
    // elements — the new-order banner and the sound pill — and both must be
    // pointer-events-none containers (their buttons carry pointer-events-auto,
    // asserted against the DOM above).
    const src = readFileSync(resolve(__dirname, '../src/components/alerts/OrderAlertProvider.jsx'), 'utf8');
    const fixedClasses = src.match(/className="[^"]*\bfixed\b[^"]*"/g) || [];
    expect(fixedClasses.length).toBe(2); // new-order-alert + sound-indicator
    fixedClasses.forEach((cls) => {
      expect(cls).toContain('pointer-events-none');
    });
    // The unlock prompt is never a fixed element of its own — it is a child
    // of the sound pill cluster (DOM-asserted above).
  });

  it('POS sound state is rendered in-flow inside the POS chrome, not fixed', () => {
    const src = readFileSync(resolve(__dirname, '../src/components/alerts/POSSoundChip.jsx'), 'utf8');
    expect(src).not.toContain('fixed');
    expect(src).not.toContain('absolute');
    // And the POS header actually mounts it.
    const pos = readFileSync(resolve(__dirname, '../src/components/pos/StandardPOSInterface.jsx'), 'utf8');
    expect(pos).toContain('POSSoundChip');
  });
});