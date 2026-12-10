import { describe, it, expect } from 'vitest';
import { autoCloseSession } from '../base44/shared/posTillSession.ts';

// The nightly day-end sweep and the till-login bridge share ONE auto-close
// write: the session closes with its expected balance, variance 0 by carry
// (no physical count was taken) and the drawer cash becomes the next
// session's opening float.
describe('autoCloseSession (day-end sweep close write)', () => {
  const makeBase44 = () => {
    const updates = [];
    return {
      updates,
      asServiceRole: {
        entities: {
          CashSession: { update: async (id, data) => { updates.push({ id, data }); return data; } },
        },
      },
    };
  };

  it('closes with the expected balance and zero variance', async () => {
    const base44 = makeBase44();
    await autoCloseSession(
      base44,
      { id: 's1' },
      { expected: 123.456, autoCashSales: 50 },
      'Day End (auto)',
      'test note'
    );
    expect(base44.updates).toHaveLength(1);
    const { id, data } = base44.updates[0];
    expect(id).toBe('s1');
    expect(data.status).toBe('closed');
    expect(data.expected_balance).toBe(123.46); // rounded to cents
    expect(data.counted_cash).toBe(123.46);
    expect(data.closing_float).toBe(123.46); // carried to the next session
    expect(data.variance).toBe(0);
    expect(data.variance_note).toBe('test note');
    expect(data.closed_by_name).toBe('Day End (auto)');
    expect(new Date(data.closed_at).getTime()).not.toBeNaN();
  });

  it('handles missing figures safely', async () => {
    const base44 = makeBase44();
    await autoCloseSession(base44, { id: 's2' }, {}, 'Day End (auto)', 'note');
    const data = base44.updates[0].data;
    expect(data.expected_balance).toBe(0);
    expect(data.closing_float).toBe(0);
    expect(data.variance).toBe(0);
  });
});