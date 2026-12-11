import { describe, it, expect } from 'vitest';
import { makeDb, makeClient } from './support/fakeBase44.js';
import {
  occupyTableForOrder,
  releaseTableWhenOrderDone,
  isOrderDoneStatus,
} from '../base44/shared/tableOccupancy.ts';

// A dine-in POS sale must OCCUPY its table for the life of the order, and the
// table must be freed when that order is completed — but never while another
// party is still on it (open check pointer or another live order).

const VENDOR = 'vendor-1';

const seedDb = (tableOverrides = {}, orders = []) => {
  const db = makeDb({
    Table: [{
      id: 't1', vendor_id: VENDOR, table_number: 'T1', status: 'available',
      current_order_id: null, guest_session_epoch: 2, ...tableOverrides,
    }],
    Order: orders,
  });
  return db;
};

describe('occupyTableForOrder', () => {
  it('seats an available table', async () => {
    const db = seedDb();
    await occupyTableForOrder(makeClient(db), VENDOR, 't1', 'o1');
    expect(db.tables.Table[0].status).toBe('occupied');
  });

  it('never flattens a table carrying an open check', async () => {
    const db = seedDb({ status: 'needs_bill', current_order_id: 'other-check' });
    await occupyTableForOrder(makeClient(db), VENDOR, 't1', 'o1');
    expect(db.tables.Table[0].status).toBe('needs_bill');
  });

  it('ignores a table of another store', async () => {
    const db = seedDb({ vendor_id: 'someone-else' });
    await occupyTableForOrder(makeClient(db), VENDOR, 't1', 'o1');
    expect(db.tables.Table[0].status).toBe('available');
  });
});

describe('releaseTableWhenOrderDone', () => {
  it('frees the table when its order is completed', async () => {
    const db = seedDb({ status: 'occupied' }, [
      { id: 'o1', vendor_id: VENDOR, table_id: 't1', status: 'delivered' },
    ]);
    await releaseTableWhenOrderDone(makeClient(db), VENDOR, 't1', 'o1');
    const t = db.tables.Table[0];
    expect(t.status).toBe('available');
    expect(t.bill_closed_at).toBeNull();
    expect(t.guest_session_epoch).toBe(3);
  });

  it('keeps the table occupied while another party is still on it', async () => {
    const db = seedDb({ status: 'occupied' }, [
      { id: 'o1', vendor_id: VENDOR, table_id: 't1', status: 'delivered' },
      { id: 'o2', vendor_id: VENDOR, table_id: 't1', status: 'preparing' },
    ]);
    await releaseTableWhenOrderDone(makeClient(db), VENDOR, 't1', 'o1');
    expect(db.tables.Table[0].status).toBe('occupied');
  });

  it('keeps the table occupied while a different check pointer is open', async () => {
    const db = seedDb({ status: 'occupied', current_order_id: 'check-9' }, [
      { id: 'o1', vendor_id: VENDOR, table_id: 't1', status: 'delivered' },
    ]);
    await releaseTableWhenOrderDone(makeClient(db), VENDOR, 't1', 'o1');
    expect(db.tables.Table[0].status).toBe('occupied');
  });
});

describe('isOrderDoneStatus', () => {
  it('treats delivered and cancelled as done', () => {
    expect(isOrderDoneStatus('delivered')).toBe(true);
    expect(isOrderDoneStatus('cancelled')).toBe(true);
    expect(isOrderDoneStatus('ready')).toBe(false);
  });
});