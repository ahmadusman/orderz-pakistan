// DESIGN CONTROL — who controls a group's look.
//
// A restaurant group (PublicVendorProfile.group_id is the source of truth) has
// exactly ONE design master: the store whose design edits, template applies and
// schedules flow to every other branch. Every other store is a clone with
// design_locked = true — it receives the look but cannot change it (the guards
// in base44/shared/vendorTemplates.ts enforce that server-side).
//
// The admin Design Control screen (manageRestaurantGroup actions
// set_design_master / set_design_lock) computes its writes here, so the
// "exactly one master, never zero unlocked stores" invariant can never drift
// from the screen. NO SDK imports — pure data logic.

export const NO_UNLOCKED_STORE_ERROR =
  'A group must keep at least one store unlocked. Make another store the design master first.';

/** A branch that receives the group's design but cannot change it. */
export function cloneDesignFields() {
  return { design_role: 'clone', design_locked: true };
}

/** A store that owns its own design (standalone, or the group's master). */
export function masterDesignFields() {
  return { design_role: 'master', design_locked: false };
}

/** The group's current design master, or null when none is marked. */
export function designMasterOf(members: any[]): any {
  const list = Array.isArray(members) ? members : [];
  return list.find((m) => String(m?.design_role || 'master') === 'master') || null;
}

/**
 * Move design control to one store: it becomes master and unlocked, and EVERY
 * other store in the group becomes a locked clone. Exactly one master results.
 */
export function planSetMaster(members: any[], masterVendorId: string) {
  const list = Array.isArray(members) ? members : [];
  const target = String(masterVendorId || '');
  if (!list.some((m) => String(m.vendor_id) === target)) {
    return { error: 'That store is not in this group.', status: 404, patches: [] as any[] };
  }
  return {
    patches: list.map((m) => ({
      vendor_id: String(m.vendor_id),
      fields: String(m.vendor_id) === target ? masterDesignFields() : cloneDesignFields(),
    })),
  };
}

/**
 * Lock or unlock ONE store without changing who the master is — an admin can
 * temporarily unlock a clone so it can edit, or freeze any store.
 *
 * A group must always keep at least one unlocked store, so locking the last one
 * is refused and the caller keeps the current state.
 */
export function planSetLock(members: any[], vendorId: string, locked: boolean) {
  const list = Array.isArray(members) ? members : [];
  const target = String(vendorId || '');
  const member = list.find((m) => String(m.vendor_id) === target);
  if (!member) {
    return { error: 'That store is not in this group.', status: 404, patches: [] as any[] };
  }
  const nextLocked = locked === true;
  if (nextLocked) {
    const staysUnlocked = list.some(
      (m) => String(m.vendor_id) !== target && m.design_locked !== true
    );
    if (!staysUnlocked) {
      return { error: NO_UNLOCKED_STORE_ERROR, status: 400, patches: [] as any[] };
    }
  }
  return { patches: [{ vendor_id: target, fields: { design_locked: nextLocked } }] };
}