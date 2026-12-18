import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import * as serverMirror from '../base44/shared/riderMirror.ts';
import { assignedRiderOf, IN_HOUSE_ACTIVE_STATUSES as CLIENT_ACTIVE } from '../src/lib/riderAssignment';
import { activeInHouseDispatch as clientActive } from '../src/lib/riderAssignment';

// Build-time guard for the rider-assignment model.
//
// DeliveryDispatch (partner 'in_house', live status) is the SOURCE OF TRUTH for
// which rider has an order. Order.delivery_rider_id / _name / _phone is a
// READ-ONLY MIRROR, projected from that dispatch by base44/shared/riderMirror.ts
// — always as a set of three, because display surfaces and receipts read
// delivery_rider_NAME and an id-only stamp renders as "no rider".
//
// The regression this guards: Order Management, RiderGateDialog and
// manageRiderDelivery each wrote their own rider fields, so a reassign could
// mix identities, a deactivated rider could still carry an order out, and an
// in-house assign could overwrite a live Uber Direct dispatch.
//
// RULES
//   1. riderMirror.ts is the ONLY place an Order's delivery_rider_* is written.
//   2. Every mirror write carries the id, the name and the phone together.
//   3. The server helper and its browser mirror agree on the in-house lane.
//
// Scan methodology (mirrors orderStatusWrites.test.js): walk src/ and base44/
// (skipping node_modules/.git/archive), brace-match the first object argument of
// every entities.Order write call, and inspect the delivery_rider_* keys.

const REPO_ROOT = path.resolve(__dirname, '..');
const EXCLUDE_DIRS = new Set(['node_modules', '.git', 'archive']);
const CALL_RE = /entities\.Order\.(update|updateMany|bulkUpdate|create|bulkCreate)\s*\(/g;
const ID_KEY = /(^|[^a-zA-Z_])delivery_rider_id\s*:/;
const NAME_KEY = /(^|[^a-zA-Z_])delivery_rider_name\s*:/;
const PHONE_KEY = /(^|[^a-zA-Z_])delivery_rider_phone\s*:/;

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (EXCLUDE_DIRS.has(entry.name)) continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, acc);
    else if (/\.(jsx|js|ts|tsx)$/.test(entry.name)) acc.push(p);
  }
  return acc;
}

// Brace-matched first object argument of a call, or null when the call has no
// object literal first argument (e.g. Order.update(orderId, data) — dynamic).
function firstObjectArgBlock(src, callStartIdx) {
  let i = callStartIdx;
  while (i < src.length && src[i] !== '{' && src[i] !== ')' && src[i] !== ';') i++;
  if (src[i] !== '{') return null;
  let depth = 0, k = i;
  while (k < src.length) {
    const ch = src[k];
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return src.slice(i, k + 1); }
    else if (ch === "'" || ch === '"' || ch === '`') {
      const q = ch; k++;
      while (k < src.length && src[k] !== q) { if (src[k] === '\\') k++; k++; }
    }
    k++;
  }
  return null;
}

function riderWrites() {
  const found = [];
  const files = walk(path.join(REPO_ROOT, 'src')).concat(walk(path.join(REPO_ROOT, 'base44')));
  for (const abs of files) {
    const src = fs.readFileSync(abs, 'utf8');
    let m;
    CALL_RE.lastIndex = 0;
    while ((m = CALL_RE.exec(src))) {
      const block = firstObjectArgBlock(src, m.index + m[0].length);
      if (block && (ID_KEY.test(block) || NAME_KEY.test(block) || PHONE_KEY.test(block))) {
        found.push({
          file: path.relative(REPO_ROOT, abs),
          line: src.slice(0, m.index).split('\n').length,
          hasId: ID_KEY.test(block),
          hasName: NAME_KEY.test(block),
          hasPhone: PHONE_KEY.test(block),
        });
      }
    }
  }
  return found;
}

describe('rider mirror — one writer, all three keys', () => {
  it('only riderMirror.ts writes an Order rider field', () => {
    const writers = [...new Set(riderWrites().map((w) => w.file))];
    expect(
      writers,
      'A rider field is written outside base44/shared/riderMirror.ts. The in-house ' +
      'dispatch is the source of truth and the order fields are its mirror — route ' +
      'the write through applyRiderMirror / clearRiderMirror instead:\n' +
      JSON.stringify(riderWrites(), null, 2)
    ).toEqual(['base44/shared/riderMirror.ts']);
  });

  it('every mirror write stamps id, name and phone together', () => {
    const offenders = riderWrites().filter((w) => !(w.hasId && w.hasName && w.hasPhone));
    expect(
      offenders,
      'A rider mirror write split the three keys — an id-only assignment renders as ' +
      '"no rider" on receipts and the orders panel:\n' + JSON.stringify(offenders, null, 2)
    ).toEqual([]);
  });

  it('the helper projects the name and phone from the roster, never from the caller', () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'base44/shared/riderMirror.ts'), 'utf8');
    expect(src).toMatch(/delivery_rider_id:\s*dispatch\.rider_id/);
    expect(src).toMatch(/delivery_rider_name:\s*rider\?\.name/);
    expect(src).toMatch(/delivery_rider_phone:\s*rider\?\.phone/);
    // A partner courier leaves the mirror empty.
    expect(src).toMatch(/isInHouseDispatch\(dispatch\)/);
  });
});

describe('rider mirror — the in-house lane only', () => {
  const live = { partner: 'in_house', rider_id: 'r1', status: 'driver_assigned', created_date: '2026-01-01' };

  it('never adopts a partner dispatch as the in-house assignment', () => {
    expect(serverMirror.activeInHouseDispatch([{ partner: 'uber_direct', rider_id: 'x', status: 'dispatched' }])).toBeNull();
    expect(serverMirror.activeInHouseDispatch([{ ...live, partner: 'uber_direct' }])).toBeNull();
    expect(clientActive([{ partner: 'uber_direct', rider_id: 'x', status: 'dispatched' }])).toBeNull();
  });

  it('ignores dead dispatches — a cancelled one is never revived', () => {
    for (const status of ['cancelled', 'failed', 'delivered']) {
      expect(serverMirror.activeInHouseDispatch([{ ...live, status }])).toBeNull();
    }
    expect(serverMirror.activeInHouseDispatch([live])).toEqual(live);
  });

  it('the dispatch query is scoped to the in-house lane and live statuses', () => {
    expect(serverMirror.IN_HOUSE_DISPATCH_QUERY).toEqual({
      partner: 'in_house',
      status: { $in: serverMirror.IN_HOUSE_ACTIVE_STATUSES },
    });
    expect(serverMirror.IN_HOUSE_ACTIVE_STATUSES).not.toContain('cancelled');
    expect(serverMirror.IN_HOUSE_ACTIVE_STATUSES).not.toContain('failed');
    expect(serverMirror.IN_HOUSE_ACTIVE_STATUSES).not.toContain('delivered');
  });
});

describe('rider mirror — the server helper and its browser mirror agree', () => {
  it('exposes the same active-status list', () => {
    expect(CLIENT_ACTIVE).toEqual(serverMirror.IN_HOUSE_ACTIVE_STATUSES);
  });

  it('picks the same dispatch for every shape', () => {
    const cases = [
      [],
      [{ partner: 'in_house', rider_id: 'r1', status: 'driver_assigned' }],
      [{ partner: 'uber_direct', status: 'dispatched' }],
      [
        { partner: 'in_house', rider_id: 'old', status: 'cancelled', created_date: '2026-01-01' },
        { partner: 'in_house', rider_id: 'new', status: 'picked_up', created_date: '2026-02-01' },
      ],
    ];
    for (const list of cases) {
      expect(clientActive(list)?.rider_id ?? null).toBe(serverMirror.activeInHouseDispatch(list)?.rider_id ?? null);
    }
  });

  it('shows the dispatch rider over the order mirror, and falls back for legacy rows', () => {
    const order = { id: 'o1', delivery_rider_id: 'old', delivery_rider_name: 'Old', delivery_rider_phone: '111' };
    const dispatch = { order_id: 'o1', partner: 'in_house', rider_id: 'new', rider_name: 'New', status: 'dispatched' };
    const riders = [{ id: 'new', name: 'New', phone: '222' }];
    expect(assignedRiderOf(order, [dispatch], riders)).toMatchObject({ id: 'new', name: 'New', phone: '222' });
    // Backfill not reached this row yet: the mirror still answers.
    expect(assignedRiderOf(order, [], riders)).toMatchObject({ id: 'old', name: 'Old', phone: '111' });
    // Nobody assigned.
    expect(assignedRiderOf({ id: 'o2' }, [], [])).toBeNull();
  });
});

describe('rider mirror — receipts still fall back to the roster', () => {
  it('rider slips resolve the name from the roster when the order lacks it', () => {
    for (const rel of ['src/lib/receiptLayout.js', 'base44/shared/receiptLayout.ts']) {
      const src = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(
        src,
        rel + ' lost its rider roster fallback — legacy id-only assignments ' +
        'would print slips with no rider line again.'
      ).toMatch(/opts\.riders/);
    }
  });
});