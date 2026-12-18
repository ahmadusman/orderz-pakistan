import { riderFloat } from '@/lib/cashCompute';
import { assignedRiderOf } from '@/lib/riderAssignment';

// Pure roster logic for the vendor-facing rider roster (Orders screen drawer)
// and the rider-assignment dropdowns. tests/riderRoster.test.js pins the
// one-way-door rules: inactive riders stay listed with a Reactivate action,
// and "Add rider" is never gated on having riders.

// Assignment surfaces (dropdowns) must only offer ACTIVE riders. Inactive
// riders are never assignable — but they stay listed in the roster drawer.
export function activeRidersOf(riders) {
  return (riders || []).filter((r) => r.is_active !== false);
}

// The roster drawer's view model — built from ALL riders, never filtered.
// Inactive riders are never hidden: they carry a Reactivate action, and a
// rider holding unsettled COD cash stays visible until the float is settled.
export function rosterViewModel(riders, orders, movements, dispatches = []) {
  const cards = (riders || []).map((rider) => {
    const isInactive = rider.is_active === false;
    const float = riderFloat(rider.id, orders, movements);
    // Who has an order comes from the live in-house DISPATCH; the order's
    // rider field is only its mirror (assignedRiderOf falls back to it for
    // rows the backfill has not reached).
    const activeDeliveries = (orders || []).filter(
      (o) => o.status === 'out_for_delivery' && assignedRiderOf(o, dispatches)?.id === rider.id
    ).length;
    return {
      rider,
      isInactive,
      float,
      activeDeliveries,
      // Inactive riders expose Reactivate — never a dead end.
      toggleAction: isInactive ? 'reactivate' : 'deactivate',
    };
  });
  return {
    // "Add rider" is always available — never gated on an existing roster.
    showAddRider: true,
    active: cards.filter((c) => !c.isInactive),
    inactive: cards.filter((c) => c.isInactive),
  };
}

// Confirmation shown before deactivating a rider. Deactivating never hides a
// rider with unsettled COD cash — the confirmation says so, and they stay in
// the roster's Inactive section until the float is settled in Money → Cash.
export function deactivateConfirm(card, currency) {
  const { rider, float, activeDeliveries } = card;
  const lines = [
    `${rider.name} stops appearing in new order assignment, but stays on your roster as Inactive and can be reactivated at any time.`,
  ];
  if (activeDeliveries > 0) {
    lines.push(`They currently have ${activeDeliveries} delivery${activeDeliveries > 1 ? 'ies' : ''} out for delivery.`);
  }
  if (float && float.outstanding > 0.01) {
    lines.push(
      `They hold ${currency} ${float.outstanding.toFixed(2)} in COD cash — they stay visible in the roster until you settle it in Money → Cash.`
    );
  }
  return {
    title: 'Deactivate rider?',
    body: lines.join(' '),
    tone: 'danger',
    confirmLabel: 'Deactivate',
    cancelLabel: 'Cancel',
  };
}