import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requireManagerPin } from '../base44/shared/managerPin.ts';

// Guard for the manager-PIN gate that stands in front of the sensitive till
// actions (refund, cancel, issue, dispatch).
//
// What this pins down, because each one is a way the gate could silently stop
// being a gate:
//   • FAIL CLOSED — a blank / malformed PIN, an unknown PIN, an inactive staff
//     member and a non-manager PIN all refuse. There is no path that returns
//     ok:true without a matching active manager.
//   • A lookup error refuses (503) instead of falling through as approved.
//   • RATE LIMITED — guesses are bounded per vendor and per terminal, and the
//     budget is consumed before the staff lookup.
//   • NEVER LEAKS — the returned manager carries no pin_code / permissions and
//     the raw PIN never appears in the result.
//
// The rate limiter is module-level state, so every test uses its OWN vendor id
// to get a fresh budget instead of resetting the shared buckets.

const staffRow = (over = {}) => ({
  id: 'staff-1', vendor_id: 'v1', name: 'Ayesha', role: 'manager',
  pin_code: '4821', is_active: true, permissions: {}, ...over,
});

function clientWith(rows, { fail = false } = {}) {
  return {
    entities: {
      Staff: {
        filter: vi.fn(async () => {
          if (fail) throw new Error('db down');
          return rows;
        }),
      },
    },
  };
}

describe('manager PIN gate — fails closed', () => {
  let n = 0;
  const vendor = () => `vendor-closed-${++n}`;

  it('refuses a missing, blank or malformed PIN without even looking up staff', async () => {
    for (const pin of [undefined, null, '', '   ', '12', 'abcd', '12 34', '123456789']) {
      const client = clientWith([staffRow()]);
      const res = await requireManagerPin({
        client, vendorId: vendor(), pin, terminalId: 't1', action: 'refund',
      });
      expect(res.ok).toBe(false);
      expect(client.entities.Staff.filter).not.toHaveBeenCalled();
    }
  });

  it('refuses an unknown PIN', async () => {
    const client = clientWith([]); // nothing matches the filter
    const res = await requireManagerPin({
      client, vendorId: vendor(), pin: '9999', terminalId: 't1', action: 'refund',
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(403);
  });

  it('refuses a staff member who is not a manager and has no order-edit trust', async () => {
    const client = clientWith([staffRow({ role: 'cashier', permissions: {} })]);
    const res = await requireManagerPin({
      client, vendorId: vendor(), pin: '4821', terminalId: 't1', action: 'refund',
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(403);
  });

  it('refuses (503) when the staff lookup throws, never approving on an error', async () => {
    const client = clientWith([staffRow()], { fail: true });
    const res = await requireManagerPin({
      client, vendorId: vendor(), pin: '4821', terminalId: 't1', action: 'refund',
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(503);
  });
});

describe('manager PIN gate — approves and never leaks', () => {
  it('returns only id, name and role for a manager — no pin, no hash, no permissions', async () => {
    const res = await requireManagerPin({
      client: clientWith([staffRow()]),
      vendorId: 'vendor-approve',
      pin: '4821',
      terminalId: 'terminal-approve',
      action: 'refund',
    });
    expect(res.ok).toBe(true);
    expect(res.manager).toEqual({ id: 'staff-1', name: 'Ayesha', role: 'manager' });
    const serialised = JSON.stringify(res);
    expect(serialised).not.toMatch(/4821/);
    expect(serialised).not.toMatch(/pin_code/);
    expect(serialised).not.toMatch(/permissions/);
  });

  it('accepts a staff member explicitly trusted with order edits', async () => {
    const res = await requireManagerPin({
      client: clientWith([staffRow({ role: 'supervisor', permissions: { edit_orders: true } })]),
      vendorId: 'vendor-edit-trust',
      pin: '4821',
      terminalId: 'terminal-edit-trust',
      action: 'cancel',
    });
    expect(res.ok).toBe(true);
  });

  it('looks the PIN up inside the calling vendor only', async () => {
    const client = clientWith([staffRow()]);
    await requireManagerPin({
      client, vendorId: 'vendor-scoped', pin: '4821', terminalId: 't-scoped', action: 'refund',
    });
    expect(client.entities.Staff.filter).toHaveBeenCalledWith({
      vendor_id: 'vendor-scoped', pin_code: '4821', is_active: true,
    });
  });
});

describe('manager PIN gate — rate limited', () => {
  beforeEach(() => { /* buckets are per key; each test uses its own */ });

  it('stops a guessing run on one terminal and keeps refusing after the budget is gone', async () => {
    const vendorId = 'vendor-flood';
    const terminalId = 'terminal-flood';
    const client = clientWith([]); // every guess is wrong

    const outcomes = [];
    for (let i = 0; i < 12; i++) {
      outcomes.push(await requireManagerPin({
        client, vendorId, pin: '0000', terminalId, action: 'refund',
      }));
    }

    // The first attempts are checked (and refused); the rest are cut off before
    // the lookup, so a correct PIN afterwards cannot be brute-forced in.
    expect(outcomes.some((o) => !o.ok && o.status === 429)).toBe(true);
    const lookups = client.entities.Staff.filter.mock.calls.length;
    expect(lookups).toBeLessThan(12);

    // Even a VALID PIN is refused once the budget is spent.
    const after = await requireManagerPin({
      client: clientWith([staffRow()]), vendorId, pin: '4821', terminalId, action: 'refund',
    });
    expect(after.ok).toBe(false);
    expect(after.status).toBe(429);
  });
});