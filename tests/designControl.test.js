// DESIGN CONTROL — one design master per restaurant group.
//
// These tests prove the invariant the admin Design Control screen relies on:
//   - "Make master" leaves EXACTLY ONE master and locks every other branch;
//   - the lock toggle never leaves a group with zero unlocked stores;
//   - locking/unlocking never changes who the master is.
import { describe, it, expect } from 'vitest';
import {
  NO_UNLOCKED_STORE_ERROR,
  designMasterOf,
  planSetLock,
  planSetMaster,
} from '../base44/shared/designControl.ts';

const members = () => [
  { vendor_id: 'A', vendor_store_name: 'Main', design_role: 'master', design_locked: false },
  { vendor_id: 'B', vendor_store_name: 'Clone', design_role: 'clone', design_locked: true },
  { vendor_id: 'C', vendor_store_name: 'Other', design_role: 'clone', design_locked: true },
];

describe('set design master', () => {
  it('leaves exactly ONE master and locks every other branch', () => {
    const plan = planSetMaster(members(), 'B');
    expect(plan.error).toBeUndefined();

    const byId = Object.fromEntries(plan.patches.map((p) => [p.vendor_id, p.fields]));
    expect(byId.B).toEqual({ design_role: 'master', design_locked: false });
    expect(byId.A).toEqual({ design_role: 'clone', design_locked: true });
    expect(byId.C).toEqual({ design_role: 'clone', design_locked: true });

    const masters = plan.patches.filter((p) => p.fields.design_role === 'master');
    expect(masters).toHaveLength(1);
  });

  it('refuses a store that is not in the group', () => {
    const plan = planSetMaster(members(), 'Z');
    expect(plan.status).toBe(404);
    expect(plan.patches).toHaveLength(0);
  });

  it('reports the current master', () => {
    expect(designMasterOf(members())?.vendor_id).toBe('A');
  });
});

describe('design lock toggle', () => {
  it('unlocks a clone without changing the master', () => {
    const plan = planSetLock(members(), 'C', false);
    expect(plan.error).toBeUndefined();
    expect(plan.patches).toEqual([{ vendor_id: 'C', fields: { design_locked: false } }]);
  });

  it('refuses to lock the last unlocked store', () => {
    const plan = planSetLock(members(), 'A', true);
    expect(plan.error).toBe(NO_UNLOCKED_STORE_ERROR);
    expect(plan.status).toBe(400);
    expect(plan.patches).toHaveLength(0);
  });

  it('allows locking the master while another store stays unlocked', () => {
    const rows = members().map((m) =>
      m.vendor_id === 'C' ? { ...m, design_locked: false } : m
    );
    const plan = planSetLock(rows, 'A', true);
    expect(plan.error).toBeUndefined();
    expect(plan.patches).toEqual([{ vendor_id: 'A', fields: { design_locked: true } }]);
  });
});