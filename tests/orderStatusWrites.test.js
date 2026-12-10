import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// Build-time guard for the "direct Order.status write outside the canonical
// status function" fault class. This bug shipped as rider-less out_for_delivery
// orders reaching 'delivered' (Delivery Management wrote status directly) and
// as premature "assigned" toasts over failed writes. The same guard pattern as
// tests/designConfigConsistency.test.js and tests/dashboardTheme.test.js —
// both of which have caught real bugs here.
//
// RULES
//   1. The ONLY free-standing status-transition writer is the canonical
//      function: base44/functions/updateOrderStatus/entry.ts (it enforces the
//      rider gate server-side).
//   2. Any OTHER module whose entities.Order update/create/bulk call carries a
//      literal `status:` key or a `{ status }` shorthand must be listed in
//      ALLOWED_STATUS_WRITERS with a reason. Adding an entry requires saying
//      why it bypasses the canonical gate.
//   3. src/pages/OrderManagement.jsx also performs a DYNAMIC
//      Order.update(orderId, data) whose payload could smuggle a status key
//      past the literal scan — its `if (data.status)` routing branch is
//      asserted separately below.
//
// Scan methodology (the previous manual sweep in this project returned a false
// negative because its regex was double-escaped and matched a literal string
// instead of a pattern). This test:
//   - walks src/ and base44/ (skipping node_modules/.git/archive),
//   - brace-matches the first object argument of every
//     entities.Order.(update|updateMany|bulkUpdate|create|bulkCreate) call,
//   - and flags blocks containing a status KEY (not payment_status etc.):
//       explicit:  /(^|[^a-zA-Z_])status\s*:/
//       shorthand:  /[{,]\s*status\s*[,}]/
// Both patterns are written ONCE (single escaping) and applied to raw source.

const REPO_ROOT = path.resolve(__dirname, '..');
const EXCLUDE_DIRS = new Set(['node_modules', '.git', 'archive']);

// relPath -> reason. Keep entries alphabetical. Every entry must still write
// Order.status — the "no dead entries" test below removes the temptation to
// grandfather modules that no longer need it.
const ALLOWED_STATUS_WRITERS = {
  'base44/functions/activateScheduledOrders/entry.ts': 'Scheduled → pending when the pickup window opens (timer-driven, not a staff transition).',
  'base44/functions/manageKdsRounds/entry.ts': 'KDS board advance (item/board status), not a fulfillment transition.',
  'base44/functions/manageOrderIssue/entry.ts': 'Issue-driven cancellation writes the frozen cancellation record alongside status.',
  'base44/functions/managePOSTerminal/entry.ts': 'POS settle_check (paid + delivered in one settlement write) and terminal order creation (initial status, not a transition).',
  'base44/functions/manageRiderDelivery/entry.ts': 'assign_rider stamps rider + out_for_delivery atomically (safe today: same write carries the rider); cancel_dispatch restores confirmed; complete_delivery marks delivered from the rider flow. FLAGGED for routing through the gate.',
  'base44/functions/manageUberDelivery/entry.ts': 'resolve_failure switches a failed dispatch to pickup/ready through the canonical refund path.',
  'base44/functions/payfastCallback/entry.ts': 'Verified gateway callback writes paid + confirmed in ONE write (a payment status alone would leave a paid order unworkable); the trust boundary is the SHA-256 signature check, not a staff action.',
  'base44/functions/verifyManualPayment/entry.ts': 'Vendor confirms a manual transfer: paid + confirmed in ONE write so an order is never paid but unworkable.',
  'base44/functions/updateOrderStatus/entry.ts': 'THE canonical status function — owns the rider gate.',
  'base44/shared/uberDirect.ts': 'Uber Direct driver-webhook mirror (partner reports pickup/delivered; trust boundary is the webhook signature check).',
};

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

const STATUS_KEY_EXPLICIT = /(^|[^a-zA-Z_])status\s*:/;
const STATUS_KEY_SHORTHAND = /[{,]\s*status\s*[,}]/;
const CALL_RE = /entities\.Order\.(update|updateMany|bulkUpdate|create|bulkCreate)\s*\(/g;

function statusWriteOffenders() {
  const offenders = [];
  const files = walk(path.join(REPO_ROOT, 'src')).concat(walk(path.join(REPO_ROOT, 'base44')));
  for (const abs of files) {
    const src = fs.readFileSync(abs, 'utf8');
    let m;
    CALL_RE.lastIndex = 0;
    while ((m = CALL_RE.exec(src))) {
      const block = firstObjectArgBlock(src, m.index + m[0].length);
      if (block && (STATUS_KEY_EXPLICIT.test(block) || STATUS_KEY_SHORTHAND.test(block))) {
        const line = src.slice(0, m.index).split('\n').length;
        offenders.push({ file: path.relative(REPO_ROOT, abs), line, method: m[1] });
      }
    }
  }
  return offenders;
}

describe('Order.status write guard', () => {
  it('every direct Order.status write lives in an allowed module', () => {
    const offenders = statusWriteOffenders().filter((o) => !ALLOWED_STATUS_WRITERS[o.file]);
    expect(
      offenders,
      'Direct Order.status write outside the canonical function. Route it through ' +
      'updateOrderStatus (or manageRiderDelivery assign_rider for assignments), or add ' +
      'an ALLOWED_STATUS_WRITERS entry with a reason:\n' + JSON.stringify(offenders, null, 2)
    ).toEqual([]);
  });

  it('the allowlist names modules that still write Order.status (no dead entries)', () => {
    const filesWithWrites = new Set(statusWriteOffenders().map((o) => o.file));
    const dead = Object.keys(ALLOWED_STATUS_WRITERS).filter((k) => !filesWithWrites.has(k));
    expect(dead, 'These allowlist entries no longer write Order.status — remove them: ' + dead.join(', ')).toEqual([]);
  });

  it("OrderManagement's dynamic Order.update still routes status through updateOrderStatus", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'src/pages/OrderManagement.jsx'), 'utf8');
    expect(src, 'The `if (data.status)` routing branch must stay: without it the dynamic Order.update can write status directly.').toMatch(/if \(data\.status\)/);
    expect(src).toMatch(/functions\.invoke\('updateOrderStatus'/);
  });
});