import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// Build-time guard for the "delivery_rider_id written without the rider's
// name and phone" fault class. This asymmetry shipped for months without
// anyone noticing: Order Management and RiderGateDialog stamped all three
// fields, while manageRiderDelivery's assign_rider stamped ONLY the id — and
// the display surfaces (Order Management's rider section, both receipt
// layouts) read delivery_rider_NAME, so an order assigned from Delivery
// Management rendered as "no rider" everywhere else and its printed slip
// omitted the rider line. The same guard pattern as
// tests/orderStatusWrites.test.js and tests/designConfigConsistency.test.js.
//
// RULES
//   1. EVERY Order write that assigns delivery_rider_id must also assign
//      delivery_rider_name and delivery_rider_phone in the same call.
//   2. Writers are expected to take the name/phone from the SAME fetched
//      roster rider as the id (never a separately-looked-up or hardcoded
//      value) so a reassign never mixes identities.
//
// Scan methodology (mirrors orderStatusWrites.test.js): walk src/ and
// base44/ (skipping node_modules/.git/archive), brace-match the first object
// argument of every entities.Order write call, and if it carries a
// delivery_rider_id key, require the name and phone keys in the same block.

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

function riderWriteOffenders() {
  const offenders = [];
  const files = walk(path.join(REPO_ROOT, 'src')).concat(walk(path.join(REPO_ROOT, 'base44')));
  for (const abs of files) {
    const src = fs.readFileSync(abs, 'utf8');
    let m;
    CALL_RE.lastIndex = 0;
    while ((m = CALL_RE.exec(src))) {
      const block = firstObjectArgBlock(src, m.index + m[0].length);
      if (block && ID_KEY.test(block)) {
        const missing = [];
        if (!NAME_KEY.test(block)) missing.push('delivery_rider_name');
        if (!PHONE_KEY.test(block)) missing.push('delivery_rider_phone');
        if (missing.length > 0) {
          const line = src.slice(0, m.index).split('\n').length;
          offenders.push({ file: path.relative(REPO_ROOT, abs), line, method: m[1], missing });
        }
      }
    }
  }
  return offenders;
}

describe('rider field consistency guard', () => {
  it('every delivery_rider_id Order write also writes the rider name and phone', () => {
    const offenders = riderWriteOffenders();
    expect(
      offenders,
      'Order write(s) stamped delivery_rider_id without the rider name/phone — ' +
      'display surfaces and receipts read delivery_rider_name, so an id-only ' +
      'assignment renders as "no rider". Stamp delivery_rider_name and ' +
      'delivery_rider_phone from the same fetched rider (see ' +
      'manageRiderDelivery assign_rider for the canonical shape):\n' +
      JSON.stringify(offenders, null, 2)
    ).toEqual([]);
  });

  it('the fixed writer is not dead code: manageRiderDelivery still assigns riders', () => {
    const src = fs.readFileSync(
      path.join(REPO_ROOT, 'base44/functions/manageRiderDelivery/entry.ts'), 'utf8'
    );
    expect(
      src,
      'manageRiderDelivery no longer contains the full rider stamp — if the ' +
      'assign_rider action was renamed or its Order.update replaced, keep the ' +
      'id + name + phone invariant.'
    ).toMatch(/delivery_rider_id:\s*rider\.id,\s*\n\s*delivery_rider_name:\s*rider\.name,\s*\n\s*delivery_rider_phone:\s*rider\.phone/);
  });

  it('rider slips fall back to the roster when the order lacks the stored name', () => {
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