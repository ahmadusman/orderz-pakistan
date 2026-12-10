import { describe, it, expect } from 'vitest';

// One-way-door pins for the rider roster drawer. The regression these guard
// against: OrderManagement used to filter inactive riders out before the
// drawer ever saw them, so a deactivated rider vanished with no way to
// reactivate — and the vendor was left with no usable rider.

import { activeRidersOf, rosterViewModel, deactivateConfirm } from '@/lib/riderRoster';

const activeRider = { id: 'r1', name: 'Jason', is_active: true };
const inactiveRider = { id: 'r2', name: 'Sam', is_active: false };
const riderNoFlag = { id: 'r3', name: 'Dana' }; // legacy record: never explicitly deactivated

const orders = [];
const movements = [];

describe('roster lists ALL riders — inactive riders are never hidden', () => {
  it('splits the roster into visible Active and Inactive sections, keeping inactive riders', () => {
    const vm = rosterViewModel([activeRider, inactiveRider, riderNoFlag], orders, movements);
    expect(vm.active.map((c) => c.rider.name)).toEqual(['Jason', 'Dana']);
    expect(vm.inactive.map((c) => c.rider.name)).toEqual(['Sam']);
    // Nothing is dropped from either section.
    expect(vm.active.length + vm.inactive.length).toBe(3);
  });

  it('exposes a Reactivate action on every inactive rider', () => {
    const vm = rosterViewModel([inactiveRider, { ...inactiveRider, id: 'r4', name: 'Kai' }], orders, movements);
    for (const card of vm.inactive) {
      expect(card.toggleAction).toBe('reactivate');
    }
  });

  it('active riders expose Deactivate, not Reactivate', () => {
    const vm = rosterViewModel([activeRider], orders, movements);
    expect(vm.active[0].toggleAction).toBe('deactivate');
  });

  it('a rider with no is_active flag is treated as active (only an explicit false deactivates)', () => {
    const vm = rosterViewModel([riderNoFlag], orders, movements);
    expect(vm.inactive).toHaveLength(0);
    expect(vm.active).toHaveLength(1);
  });
});

describe('"Add rider" is never gated on having riders', () => {
  it('renders with an empty roster', () => {
    const vm = rosterViewModel([], orders, movements);
    expect(vm.showAddRider).toBe(true);
  });

  it('renders when every rider is inactive', () => {
    const vm = rosterViewModel([inactiveRider], orders, movements);
    expect(vm.showAddRider).toBe(true);
    expect(vm.inactive).toHaveLength(1);
  });
});

describe('deactivation confirmation says what it does', () => {
  it('mentions unsettled COD cash when the rider holds it', () => {
    const vm = rosterViewModel([activeRider], orders, movements);
    const card = vm.active[0];
    card.float = { outstanding: 42.5 };
    const confirm = deactivateConfirm(card, 'CAD');
    expect(confirm.title).toBe('Deactivate rider?');
    expect(confirm.body).toContain('reactivated at any time');
    expect(confirm.body).toContain('CAD 42.50');
    expect(confirm.body).toContain('COD cash');
  });

  it('mentions active deliveries the rider is currently out on', () => {
    const card = rosterViewModel(
      [activeRider],
      [{ delivery_rider_id: 'r1', status: 'out_for_delivery' }],
      movements
    ).active[0];
    expect(card.activeDeliveries).toBe(1);
    const confirm = deactivateConfirm(card, 'CAD');
    expect(confirm.body).toContain('1 delivery out for delivery');
  });

  it('stays a plain confirmation when the rider holds nothing', () => {
    const card = rosterViewModel([activeRider], orders, movements).active[0];
    const confirm = deactivateConfirm(card, 'CAD');
    expect(confirm.body).not.toContain('COD cash');
    expect(confirm.body).not.toContain('out for delivery');
  });
});

describe('assignment dropdowns only offer active riders', () => {
  it('filters inactive riders out of assignment, without dropping them from the roster', () => {
    const all = [activeRider, inactiveRider, riderNoFlag];
    expect(activeRidersOf(all).map((r) => r.name)).toEqual(['Jason', 'Dana']);
    // The roster model still lists all of them.
    expect(rosterViewModel(all, orders, movements).inactive.map((c) => c.rider.name)).toEqual(['Sam']);
  });

  it('is safe on an empty roster', () => {
    expect(activeRidersOf([])).toEqual([]);
    expect(activeRidersOf(undefined)).toEqual([]);
  });
});