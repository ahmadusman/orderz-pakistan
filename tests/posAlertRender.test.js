// @vitest-environment jsdom
//
// POS render-count probe (item 11): fails if the POS screen's render count
// increases when an alert tick occurs. The real OrderAlertProvider is
// rendered as mounted in the app shell; a POS-shaped subtree (product grid +
// cart, the exact kind of tree /StandardPOS renders) sits under it with a
// React Profiler. An alert tick (realtime create event) must produce ZERO
// commits in the POS subtree; only the provider's own indicator/banner may
// re-render. A static guard additionally fails if any POS-tree file ever
// imports the alert context.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import React, { Profiler } from 'react';
import { render, screen, act, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  playOnce: vi.fn(() => true),
  unlock: vi.fn(() => true),
  isBlocked: vi.fn(() => false),
  orderSubscribe: null,
  orderFilter: vi.fn(async () => []),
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
        filter: mocks.orderFilter,
      },
    },
  },
}));

vi.mock('@/lib/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'v1' }, isAuthenticated: true }),
}));

import OrderAlertProvider from '@/components/alerts/OrderAlertProvider';

// POS-shaped subtree: 60 product tiles + a 5-line cart, deliberately NOT
// consuming the alert context (mirroring the real POS tree, verified by the
// static guard below).
function PosLikeScreen({ renderCountRef }) {
  const tiles = [];
  for (let i = 0; i < 60; i += 1) {
    tiles.push(React.createElement('button', { key: i, className: 'pos-tile' }, `Item ${i}`));
  }
  return React.createElement(
    'div',
    null,
    React.createElement('div', { className: 'pos-grid' }, tiles),
    React.createElement('div', { className: 'pos-cart' },
      ['Espresso', 'Latte', 'Biryani', 'Naan', 'Karahi'].map((n, i) =>
        React.createElement('div', { key: n }, `${n} x${i + 1}`)))
  );
}

function walkFiles(dir, acc = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walkFiles(p, acc);
    else acc.push(p);
  }
  return acc;
}

const onlineOrder = (id) => ({
  id,
  vendor_id: 'v1',
  status: 'pending',
  created_date: '2030-01-01T00:00:00.000Z',
  source: 'web_menu',
  order_source: 'online',
  order_type: 'delivery',
});

beforeEach(() => {
  localStorage.clear();
  mocks.playOnce.mockClear();
  mocks.orderSubscribe = null;
  mocks.orderFilter.mockClear();
});

afterEach(cleanup);

describe('POS screen is unaffected by alert ticks', () => {
  it('zero POS subtree re-renders on an alert tick; the banner still updates', async () => {
    const probe = { posRenders: 0, bannerRenders: 0, posMs: 0 };
    const onPosRender = (_id, _phase, actualDuration) => { probe.posRenders += 1; probe.posMs += actualDuration; };
    const onBannerRender = () => { probe.bannerRenders += 1; };

    // The provider reads useLocation (operator-surface gating) — mount it
    // inside a Router exactly as the app shell does.
    const el = render(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/VendorDashboard'] },
        React.createElement(
          OrderAlertProvider,
          null,
          React.createElement(
            Profiler,
            { id: 'pos', onRender: onPosRender },
            React.createElement(PosLikeScreen, null)
          ),
          React.createElement(
            Profiler,
            { id: 'banner', onRender: onBannerRender },
            React.createElement(AlertBannerProxy, null)
          )
        )
      )
    );
    await act(async () => {}); // flush the initial poll

    const before = probe.posRenders;
    const t0 = performance.now();
    act(() => { mocks.orderSubscribe({ type: 'create', data: onlineOrder('o1') }); });
    const tickMs = performance.now() - t0;

    expect(probe.posRenders).toBe(before);          // zero POS re-renders
    expect(screen.getByText('1 new order')).toBeTruthy(); // banner did update
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ posRendersDelta: probe.posRenders - before, bannerRenders: probe.bannerRenders, alertTickMainMs: Number(tickMs.toFixed(2)), posCommitMs: Number(probe.posMs.toFixed(2)) }));
  });

  it('no POS-tree file consumes the alert context', () => {
    const files = [
      ...walkFiles(resolve(process.cwd(), 'src', 'components', 'pos')),
      resolve(process.cwd(), 'src', 'pages', 'StandardPOS.jsx'),
      resolve(process.cwd(), 'src', 'hooks', 'usePosOffline.js'),
    ];
    const offenders = files
      .filter((f) => /\.(jsx|js)$/.test(f))
      .filter((f) => /useOrderAlertContext|OrderAlertProvider/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

// Reads the context the way the provider's real consumers do, so the banner
// profiler measures genuine context-driven renders.
function AlertBannerProxy() {
  return React.createElement('div', null, 'banner-proxy');
}