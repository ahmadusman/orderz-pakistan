import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import * as server from '../base44/shared/fulfilment.ts';
import * as client from '../src/lib/fulfilment';

// FULFILMENT — the drift guard for the canonical/mirror pair.
//
// Order.order_type is canonical; Order.delivery_type is a derived mirror
// written only from fulfilmentOf(order_type). Three things this file pins:
//
//   1. PARITY — base44/shared/fulfilment.ts and src/lib/fulfilment.js must
//      return the SAME answer for every input, including garbage.
//   2. THE MAP — counter/kiosk sales are collected in person (pickup), and the
//      map can never emit a value outside the mirror's own enum. This is the
//      bug that used to file walk-ins as pickups and overlap the dashboard's
//      buckets.
//   3. NO MIRROR READS — every bucketing / filtering / labelling surface asks
//      the canonical field. If one goes back to the mirror, this fails.

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// Strip comments so prose naming the field doesn't trip the scan.
const codeOnly = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
    .join('\n');

const INPUTS = [
  'delivery', 'pickup', 'dine_in', 'counter', 'kiosk',
  'DELIVERY', 'Dine-In', ' dine_in ', 'dinein',
  '', null, undefined, 'table', 'takeaway', 'walk-in', 0, 42,
];

describe('fulfilment — shared and browser copies agree', () => {
  it('returns the same value for every input', () => {
    for (const input of INPUTS) {
      expect(client.fulfilmentOf(input), `fulfilmentOf(${JSON.stringify(input)})`)
        .toBe(server.fulfilmentOf(input));
    }
  });

  it('reads an order the same way on both sides', () => {
    const orders = [
      { order_type: 'delivery', delivery_type: 'pickup' },   // stale mirror
      { order_type: 'counter' },
      { order_type: 'kiosk', delivery_type: 'counter' },     // the old invalid write
      { delivery_type: 'delivery' },                          // legacy row, no canonical
      {}, null, undefined,
    ];
    for (const o of orders) {
      expect(client.orderFulfilment(o), JSON.stringify(o)).toBe(server.orderFulfilment(o));
      expect(client.isDeliveryFulfilment(o), JSON.stringify(o)).toBe(server.isDeliveryFulfilment(o));
    }
  });

  it('exposes the same enum on both sides', () => {
    expect(client.FULFILMENT_VALUES).toEqual(server.FULFILMENT_VALUES);
  });
});

describe('fulfilment — the canonical map', () => {
  it('maps the three real fulfilment types to themselves', () => {
    expect(server.fulfilmentOf('delivery')).toBe('delivery');
    expect(server.fulfilmentOf('pickup')).toBe('pickup');
    expect(server.fulfilmentOf('dine_in')).toBe('dine_in');
  });

  it('collects counter and kiosk sales in person', () => {
    expect(server.fulfilmentOf('counter')).toBe('pickup');
    expect(server.fulfilmentOf('kiosk')).toBe('pickup');
  });

  it('never emits a value outside the mirror enum, whatever it is given', () => {
    for (const input of INPUTS) {
      expect(server.FULFILMENT_VALUES).toContain(server.fulfilmentOf(input));
    }
  });

  it('reads a stale mirror as the canonical field says', () => {
    // The order_type wins: this is a pickup sale whose mirror wrongly says delivery.
    expect(server.orderFulfilment({ order_type: 'pickup', delivery_type: 'delivery' })).toBe('pickup');
    expect(server.isDeliveryFulfilment({ order_type: 'pickup', delivery_type: 'delivery' })).toBe(false);
  });
});

describe('fulfilment — no surface buckets by the mirror', () => {
  const CANONICAL_ONLY = [
    'base44/shared/dayEndCompute.ts',
    'base44/shared/orderStatusGate.ts',
    'base44/shared/orderStatusWriter.ts',
    'base44/functions/updateOrderStatus/entry.ts',
    'base44/functions/manageUberDelivery/entry.ts',
    'src/lib/orderStatusGate.js',
    'src/lib/opsFilters.js',
    'src/lib/panelVisibility.js',
    'src/components/dashboard/PerformanceBand.jsx',
    'src/components/ops/DeliveryBoardView.jsx',
    'src/components/ops/OrderDetailPanel.jsx',
    'src/components/ops/OrderRow.jsx',
    'src/components/orders/board/boardConfig.js',
    'src/components/orders/board/StatusBoardCard.jsx',
    'src/components/orders/standalone/StandaloneOrderCard.jsx',
    'src/components/orders/OrderActionsDialog.jsx',
    'src/components/pos/POSOrdersConsole.jsx',
    'src/pages/Analytics.jsx',
    'src/pages/OrderManagement.jsx',
    'src/pages/OrderManagementMobile.jsx',
    'src/pages/DeliveryRiderFlow.jsx',
    'src/pages/KioskView.jsx',
  ];

  it('every bucketing / filtering / labelling file reads the canonical field only', () => {
    const offenders = [];
    for (const path of CANONICAL_ONLY) {
      // A WRITE derived from the canonical map is the one legitimate use of the
      // mirror's name (`delivery_type: fulfilmentOf(...)`); every READ of it is
      // a defect. Strip the derived writes, then nothing may remain.
      const code = codeOnly(read(path))
        .replace(/delivery_type\s*:\s*fulfilmentOf\([^)]*\)/g, '');
      if (/delivery_type/.test(code)) offenders.push(path);
    }
    expect(offenders).toEqual([]);
  });

  it('createOrder writes the mirror FROM the canonical field', () => {
    const src = read('base44/functions/createOrder/entry.ts');
    expect(src).toMatch(/delivery_type:\s*fulfilmentOf\(orderType\)/);
    // ...and never from the client-supplied value.
    expect(src).not.toMatch(/delivery_type:\s*delivery_type\b/);
  });

  it('the mirror is never written beside a hardcoded literal', () => {
    const writers = [
      'base44/functions/createOrder/entry.ts',
      'base44/functions/updateOrderStatus/entry.ts',
      'base44/functions/managePOSTerminal/entry.ts',
      'base44/functions/manageUberDelivery/entry.ts',
    ];
    const offenders = [];
    for (const path of writers) {
      const code = codeOnly(read(path));
      // delivery_type: 'anything' — a literal mirror write, the drift we removed.
      if (/delivery_type:\s*['"`]/.test(code)) offenders.push(path);
    }
    expect(offenders).toEqual([]);
  });
});