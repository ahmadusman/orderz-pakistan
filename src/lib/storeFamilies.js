// CLONED STORE FAMILIES — display grouping only.
//
// A store family is a source store plus everything cloned from it. Every member
// carries the same store_family_id, which equals the ORIGINAL store's own
// vendor_id (written by cloneVendor at clone time). Members stay fully separate
// stores: their own menu, orders, money, loyalty and gift cards. Grouping them
// here changes nothing in the data — it is purely how Branch Management lists
// them.
//
// Profiles without a store_family_id belong to no family (standalone stores and
// clones made before lineage was recorded); an admin can tag those with the
// one-time "Link to family" action.

const str = (v) => String(v ?? '').trim();

/** Order members deterministically: the family main store first, then oldest. */
function compareMembers(a, b) {
  return (
    String(a?.created_date || '').localeCompare(String(b?.created_date || '')) ||
    str(a?.vendor_id).localeCompare(str(b?.vendor_id))
  );
}

/**
 * Group profiles into families.
 * @returns {{ family_id: string, main: object, clones: object[], members: object[] }[]}
 *   `main` is the store whose own vendor_id IS the family id; if that store is
 *   missing (deleted, or the source was never tagged) the oldest member stands in.
 */
export function buildStoreFamilies(profiles = []) {
  const byFamily = new Map();
  for (const profile of profiles || []) {
    const familyId = str(profile?.store_family_id);
    if (!familyId) continue;
    const list = byFamily.get(familyId) || [];
    list.push(profile);
    byFamily.set(familyId, list);
  }

  return [...byFamily.entries()]
    .map(([family_id, list]) => {
      const members = [...list].sort(compareMembers);
      const main = members.find((m) => str(m.vendor_id) === family_id) || members[0];
      return {
        family_id,
        main,
        clones: members.filter((m) => m !== main),
        members,
      };
    })
    .sort(
      (a, b) =>
        str(a.main?.vendor_store_name).localeCompare(str(b.main?.vendor_store_name)) ||
        a.family_id.localeCompare(b.family_id)
    );
}

/** True when every member already shares one non-empty group_id (loyalty pooled). */
export function familySharesLoyalty(family) {
  const ids = (family?.members || []).map((m) => str(m.group_id));
  if (ids.length < 2) return false;
  return ids.every((id) => id && id === ids[0]);
}

/** Vendor ids for a share request: the main store FIRST, so it becomes the group primary. */
export function familyVendorIds(family) {
  return [family?.main, ...(family?.clones || [])].filter(Boolean).map((m) => str(m.vendor_id));
}