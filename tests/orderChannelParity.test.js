import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import * as server from '../base44/shared/orderChannel.ts';
import * as client from '../src/lib/orderChannel';
import { deriveFromLegacy } from '../base44/shared/orderSources.ts';

// ORDER CHANNEL — the drift guard for the canonical/mirror pair.
//
// Order.source is canonical; Order.order_source is a derived mirror written
// only from legacySourceFor(source). Three things this file pins:
//
//   1. PARITY — base44/shared/orderChannel.ts and src/lib/orderChannel.js must
//      answer identically for every input, including garbage.
//   2. THE MAP — the mirror is always one of the four legacy values, and it is
//      the exact inverse of the historical attribution, so a round trip
//      through the backfill can never lose a channel.
//   3. NO MIRROR READS — every bucketing / filtering / labelling surface asks
//      the canonical field (channelOf). If one goes back to the mirror, this
//      fails.

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// Strip comments so prose naming the field doesn't trip the scan.
const codeOnly = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
    .join('\n');

const CHANNELS = [
  'mobile_app', 'web_menu', 'whatsapp', 'qr_table', 'qr_general',
  'kiosk', 'table_ordering', 'pos', 'phone', 'aggregator', 'unknown',
  'WEB_MENU', ' pos ', 'qr-table', '', null, undefined, 'web', 'online',
  'counter', 'table', 0, 42,
];

const ORDERS = [
  { source: 'pos', order_source: 'counter' },
  { source: 'web_menu', order_source: 'online' },
  { source: 'kiosk' },
  { order_source: 'counter' },
  { order_source: 'table' },
  { source: 'unknown', order_source: 'kiosk' },
  { source: 'unknown', order_source: 'online' },
  { source: null, order_source: null },
  {},
  null,
  undefined,
];

describe('order channel — shared and browser copies agree', () => {
  it('maps every channel to the same legacy mirror', () => {
    for (const input of CHANNELS) {
      expect(client.legacySourceFor(input), `legacySourceFor(${JSON.stringify(input)})`)
        .toBe(server.legacySourceFor(input));
    }
  });

  it('reads an order the same way on both sides', () => {
    for (const order of ORDERS) {
      expect(client.channelOf(order), `channelOf(${JSON.stringify(order)})`)
        .toBe(server.channelOf(order));
      expect(client.channelShortLabel(order)).toBe(server.channelShortLabel(order));
      expect(client.isCounterChannel(order)).toBe(server.isCounterChannel(order));
    }
  });

  it('exposes the same channel enum on both sides', () => {
    expect(client.CHANNEL_VALUES).toEqual(server.CHANNEL_VALUES);
  });
});

describe('order channel — the canonical map', () => {
  it('never emits a value outside the legacy mirror enum', () => {
    for (const input of CHANNELS) {
      expect(['online', 'counter', 'kiosk', 'table']).toContain(server.legacySourceFor(input));
    }
  });

  it('maps each named channel to its own legacy bucket', () => {
    expect(server.legacySourceFor('pos')).toBe('counter');
    expect(server.legacySourceFor('kiosk')).toBe('kiosk');
    expect(server.legacySourceFor('table_ordering')).toBe('table');
    expect(server.legacySourceFor('qr_table')).toBe('table');
    expect(server.legacySourceFor('web_menu')).toBe('online');
    expect(server.legacySourceFor('whatsapp')).toBe('online');
    expect(server.legacySourceFor('aggregator')).toBe('online');
    expect(server.legacySourceFor(null)).toBe('online');
  });

  it('round-trips every legacy value that names exactly one channel', () => {
    // counter/kiosk/table expand to one channel and fold back to themselves, so
    // the backfill can never move an order into a different legacy bucket.
    for (const legacy of ['counter', 'kiosk', 'table']) {
      expect(server.legacySourceFor(deriveFromLegacy(legacy))).toBe(legacy);
    }
  });

  it('reads the canonical field first, the legacy mirror only as a fallback', () => {
    expect(server.channelOf({ source: 'whatsapp', order_source: 'counter' })).toBe('whatsapp');
    // A row the backfill has not reached yet still lands in the right bucket.
    expect(server.channelOf({ order_source: 'counter' })).toBe('pos');
    expect(server.channelOf({ source: 'unknown', order_source: 'table' })).toBe('table_ordering');
    // Nothing to go on reads as unknown, never as a guessed channel.
    expect(server.channelOf({})).toBe('unknown');
    expect(server.channelOf(null)).toBe('unknown');
  });
});

describe('order channel — no surface buckets by the mirror', () => {
  // Every surface that labels, buckets or filters an order by where it came
  // from. orderSources.ts (deriveFromLegacy) and the backfill function are
  // deliberately absent: they ARE the migration, reading the legacy value to
  // fill a missing canonical one.
  const CANONICAL_ONLY = [
    'base44/shared/dayEndCompute.ts',
    'base44/shared/queueDisplay.ts',
    'base44/shared/squareClient.ts',
    'base44/functions/createOrder/entry.ts',
    'base44/functions/manageKdsRounds/entry.ts',
    'base44/functions/managePOSTerminal/entry.ts',
    'base44/functions/managePOSTerminal/ordersConsole.ts',
    'base44/functions/trialHealth/entry.ts',
    'base44/functions/submitReview/entry.ts',
    'base44/functions/orderAlertSignal/entry.ts',
    'src/components/orders/board/boardConfig.js',
    'src/components/alerts/OrderAlertProvider.jsx',
    'src/components/kitchen/standalone/StandaloneKitchenTicket.jsx',
    'src/pages/KitchenDisplay.jsx',
    'src/pages/TokenQueueDisplay.jsx',
    'src/pages/WebMenu.jsx',
    'src/pages/CustomerMenu.jsx',
    'src/pages/KioskView.jsx',
  ];

  it('every bucketing / filtering / labelling file reads the canonical field only', () => {
    const offenders = [];
    for (const path of CANONICAL_ONLY) {
      const code = codeOnly(read(path));
      // A record read is `.order_source`; a query clause is `order_source: {`.
      // A derived write (`order_source: legacySourceFor(...)`) is the one
      // legitimate mention and is not matched by either.
      if (/\.order_source\b/.test(code) || /order_source\s*:\s*\{/.test(code)) {
        offenders.push(path);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('createOrder writes the mirror FROM the canonical channel', () => {
    const src = read('base44/functions/createOrder/entry.ts');
    expect(src).toMatch(/order_source:\s*legacySourceFor\(canonicalSource\)/);
    expect(src).toMatch(/source:\s*canonicalSource/);
    // The client's legacy value is never copied straight onto the record.
    expect(src).not.toMatch(/order_source:\s*order_source\b/);
  });

  it('the POS writers derive their mirror from a channel too', () => {
    const src = read('base44/functions/managePOSTerminal/entry.ts');
    expect(src).toMatch(/order_source:\s*legacySourceFor\('pos'\)/);
    expect(src).toMatch(/order_source:\s*legacySourceFor\(isGuest \? 'qr_table' : 'table_ordering'\)/);
  });
});