import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { syncUserScope } from '../../shared/vendorTemplates.ts';
import { cloneDesignFields, designMasterOf, masterDesignFields, planSetLock, planSetMaster } from '../../shared/designControl.ts';

// RESTAURANT GROUPS — the ONLY control point for pooling separate vendors.
//
// Admin-only, verified server-side: `user.role === 'admin'`. A vendor or a
// customer calling this endpoint gets a 403, and no vendor id or group_id is
// ever taken from an order, loyalty, gift-card or checkout request body — the
// group is written here and only here.
//
// What a group actually does (see base44/shared/restaurantGroup.ts): members
// keep their own menu, orders and money, but share ONE pooling scope for
// customer-owned data — the loyalty program + reward catalog, each customer's
// loyalty wallet, gift cards, and the CRM profile.
//
//   create        group_id = the FIRST chosen store's own vendor id, set on every
//                 chosen vendor's profile. Making the group id BE the primary's
//                 id is what lets the primary be recognised without an extra
//                 column: a member is the group's primary when its vendor_id IS
//                 the group id (see groupRoleFrom in restaurantGroup.ts). That
//                 primary is the only store allowed to configure the shared
//                 loyalty program + reward catalog, which live under the scope.
//                 It is also the group's DESIGN MASTER; the other chosen stores
//                 become locked clones.
//   add_vendor    joins an existing group (refused if the store is in another)
//                 as a locked clone — the group keeps exactly one design master.
//   remove_vendor clears that vendor's group_id and gives it back control of its
//                 own design. A group left with a single member is dissolved
//                 (its last member returns to standalone), because a "group" of
//                 one is not a pool.
//   list          every group with its members and each member's design state.
//   set_design_master  admin: move design control to one store (it becomes the
//                 master and unlocked; every other member becomes a locked
//                 clone). Exactly one master results. Audited.
//   set_design_lock    admin: lock/unlock ONE store without changing the master.
//                 Refused when it would leave no unlocked store. Audited.
//   merge_loyalty optional, one-off: folds the members' existing wallets into
//                 the group's ONE wallet per customer (points summed onto the
//                 survivor, duplicates retired, a note on the ledger). Without
//                 it, only points earned AFTER grouping pool.

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function ids(list: any): string[] {
  return [...new Set((Array.isArray(list) ? list : []).map((v) => String(v || '').trim()).filter(Boolean))];
}

/** Re-key the primary's loyalty program + reward catalog to the group scope. */
async function rekeyCatalog(entities: any, primary_vendor_id: string, scope_id: string) {
  const programs = rowsOf(await entities.LoyaltyProgram.filter({ vendor_id: primary_vendor_id }));
  for (const program of programs) {
    await entities.LoyaltyProgram.update(program.id, { vendor_id: scope_id });
  }
  const rewards = rowsOf(await entities.LoyaltyReward.filter({ vendor_id: primary_vendor_id }));
  for (const reward of rewards) {
    await entities.LoyaltyReward.update(reward.id, { vendor_id: scope_id });
  }
  return { programs_rekeyed: programs.length, rewards_rekeyed: rewards.length };
}

async function groupMembers(entities: any, group_id: string) {
  return rowsOf(await entities.PublicVendorProfile.filter({ group_id }));
}

/**
 * Write design fields onto each store's profile AND mirror design_locked onto its
 * user record — the design-write guards read both (applyVendorTemplate checks the
 * user record too), so they can never disagree.
 */
async function writeDesign(entities: any, patches: any[]) {
  for (const patch of patches || []) {
    const profiles = rowsOf(await entities.PublicVendorProfile.filter({ vendor_id: patch.vendor_id }));
    const profile = profiles[0];
    if (!profile) continue;
    await entities.PublicVendorProfile.update(profile.id, patch.fields);
    if (Object.prototype.hasOwnProperty.call(patch.fields, 'design_locked')) {
      try {
        await entities.User.update(patch.vendor_id, { design_locked: patch.fields.design_locked === true });
      } catch (_) {
        // Admin-created unclaimed listing without a user record.
      }
    }
  }
}

/** Best-effort admin audit trail for design-control changes. */
async function auditDesign(
  entities: any,
  user: any,
  group_id: string,
  target_vendor_id: string,
  description: string,
  old_value: string,
  new_value: string
) {
  try {
    await entities.StaffActivityLog.create({
      vendor_id: group_id,
      staff_id: String(user.id),
      staff_name: user.full_name || user.email || 'Admin',
      action_type: 'settings_changed',
      action_description: description,
      related_entity_type: 'PublicVendorProfile',
      related_entity_id: String(target_vendor_id),
      metadata: { old_value, new_value },
    });
  } catch (_) {
    // The change already happened; a failed audit write must not undo it.
  }
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'list');
    const entities = base44.asServiceRole.entities;

    // ── LIST ──────────────────────────────────────────────────────────────
    if (action === 'list') {
      const all = rowsOf(await entities.PublicVendorProfile.filter({}));
      const groups = new Map<string, any>();
      for (const profile of all) {
        const gid = String(profile.group_id || '').trim();
        if (!gid) continue;
        const group = groups.get(gid) || { group_id: gid, members: [] };
        group.members.push({
          vendor_id: profile.vendor_id,
          store_name: profile.vendor_store_name || '',
          logo_url: profile.vendor_logo_url || '',
          design_role: String(profile.design_role || 'master'),
          design_locked: profile.design_locked === true,
        });
        groups.set(gid, group);
      }
      const list = [...groups.values()].map((group) => ({
        ...group,
        master_vendor_id: designMasterOf(group.members)?.vendor_id || '',
      }));
      return Response.json({ groups: list });
    }

    // ── CREATE ────────────────────────────────────────────────────────────
    if (action === 'create') {
      const chosen = ids(body.vendor_ids);
      if (chosen.length < 2) {
        return Response.json({ error: 'Pick at least two stores for a group.' }, { status: 400 });
      }
      const found = rowsOf(await entities.PublicVendorProfile.filter({ vendor_id: { $in: chosen } }));
      const missing = chosen.filter((id) => !found.some((p: any) => p.vendor_id === id));
      if (missing.length) {
        return Response.json(
          { error: `No store profile found for: ${missing.join(', ')}` },
          { status: 400 }
        );
      }
      const taken = found.filter((p: any) => String(p.group_id || '').trim());
      if (taken.length) {
        return Response.json(
          {
            error: `Already in a group: ${taken
              .map((p: any) => `${p.vendor_store_name || p.vendor_id} (${p.group_id})`)
              .join(', ')}`,
          },
          { status: 400 }
        );
      }

      const group_id = String(chosen[0]);
      for (const profile of found) {
        await entities.PublicVendorProfile.update(profile.id, { group_id });
      }

      // The first store is the group's PRIMARY: its loyalty program and reward
      // catalog become the group's single catalog, and it controls the group's
      // design. Every other member is a locked clone.
      const primary_vendor_id = chosen[0];
      const rekeyed = await rekeyCatalog(entities, primary_vendor_id, group_id);
      await writeDesign(entities, planSetMaster(found, primary_vendor_id).patches);
      for (const profile of found) {
        await syncUserScope(base44, String(profile.vendor_id), group_id);
      }

      return Response.json({ ok: true, group_id, primary_vendor_id, member_vendor_ids: chosen, ...rekeyed });
    }

    // ── ADD VENDOR ────────────────────────────────────────────────────────
    if (action === 'add_vendor') {
      const group_id = String(body.group_id || '').trim();
      const vendor_id = String(body.vendor_id || '').trim();
      if (!group_id || !vendor_id) {
        return Response.json({ error: 'group_id and vendor_id are required.' }, { status: 400 });
      }
      const members = await groupMembers(entities, group_id);
      if (!members.length) return Response.json({ error: 'That group has no members.' }, { status: 404 });

      const profiles = rowsOf(await entities.PublicVendorProfile.filter({ vendor_id }));
      const profile = profiles[0];
      if (!profile) return Response.json({ error: 'No store profile for that vendor.' }, { status: 404 });
      const current = String(profile.group_id || '').trim();
      if (current && current !== group_id) {
        return Response.json({ error: 'That store already belongs to another group.' }, { status: 400 });
      }
      if (current === group_id) {
        return Response.json({ ok: true, group_id, vendor_id, already_member: true });
      }
      await entities.PublicVendorProfile.update(profile.id, { group_id });
      // A joining store arrives as a locked clone: the group keeps one master.
      await writeDesign(entities, [{ vendor_id, fields: cloneDesignFields() }]);
      await syncUserScope(base44, vendor_id, group_id);
      return Response.json({ ok: true, group_id, vendor_id });
    }

    // ── REMOVE VENDOR ─────────────────────────────────────────────────────
    if (action === 'remove_vendor') {
      const vendor_id = String(body.vendor_id || '').trim();
      if (!vendor_id) return Response.json({ error: 'vendor_id is required.' }, { status: 400 });
      const profiles = rowsOf(await entities.PublicVendorProfile.filter({ vendor_id }));
      const profile = profiles[0];
      if (!profile) return Response.json({ error: 'No store profile for that vendor.' }, { status: 404 });

      const group_id = String(profile.group_id || '').trim();
      await entities.PublicVendorProfile.update(profile.id, { group_id: '' });
      // Standalone again: it owns its own design.
      await writeDesign(entities, [{ vendor_id, fields: masterDesignFields() }]);
      await base44.asServiceRole.entities.User
        .update(vendor_id, { group_id: '', design_locked: false })
        .catch(() => null);
      if (!group_id) return Response.json({ ok: true, removed: vendor_id, group_id: '' });

      // A pool of one is not a pool: dissolve it, so the survivor is standalone
      // again (its scope returns to its own vendor id) and controls its design.
      const remaining = await groupMembers(entities, group_id);
      if (remaining.length === 1) {
        await entities.PublicVendorProfile.update(remaining[0].id, { group_id: '' });
        await writeDesign(entities, [{ vendor_id: String(remaining[0].vendor_id), fields: masterDesignFields() }]);
        await base44.asServiceRole.entities.User
          .update(String(remaining[0].vendor_id), { group_id: '', design_locked: false })
          .catch(() => null);
        return Response.json({
          ok: true,
          removed: vendor_id,
          group_id,
          dissolved: true,
          dissolved_vendor_id: remaining[0].vendor_id,
        });
      }
      return Response.json({ ok: true, removed: vendor_id, group_id, remaining: remaining.length });
    }

    // ── SET DESIGN MASTER (admin) ─────────────────────────────────────────
    // Moves design control to ONE store: it becomes master + unlocked, every
    // other member becomes a locked clone. Exactly one master results.
    if (action === 'set_design_master') {
      const group_id = String(body.group_id || '').trim();
      const vendor_id = String(body.vendor_id || '').trim();
      if (!group_id || !vendor_id) {
        return Response.json({ error: 'group_id and vendor_id are required.' }, { status: 400 });
      }
      const members = await groupMembers(entities, group_id);
      if (!members.length) return Response.json({ error: 'That group has no members.' }, { status: 404 });

      const plan = planSetMaster(members, vendor_id);
      if (plan.error) return Response.json({ error: plan.error }, { status: plan.status || 400 });

      const previous = designMasterOf(members);
      const previousName = previous ? (previous.vendor_store_name || previous.vendor_id) : 'none';
      const nextName = profileName(members, vendor_id);

      await writeDesign(entities, plan.patches);
      for (const member of members) {
        await syncUserScope(base44, String(member.vendor_id), group_id);
      }
      await auditDesign(
        entities,
        user,
        group_id,
        vendor_id,
        `Design control moved to ${nextName} (group ${group_id}); all other branches locked`,
        String(previous?.vendor_id || ''),
        vendor_id
      );

      return Response.json({
        ok: true,
        group_id,
        master_vendor_id: vendor_id,
        previous_master_vendor_id: String(previous?.vendor_id || ''),
      });
    }

    // ── SET DESIGN LOCK (admin) ───────────────────────────────────────────
    // Locks/unlocks ONE store without changing who the master is. Refused when
    // it would leave the group with no unlocked store.
    if (action === 'set_design_lock') {
      const group_id = String(body.group_id || '').trim();
      const vendor_id = String(body.vendor_id || '').trim();
      if (!group_id || !vendor_id) {
        return Response.json({ error: 'group_id and vendor_id are required.' }, { status: 400 });
      }
      const members = await groupMembers(entities, group_id);
      if (!members.length) return Response.json({ error: 'That group has no members.' }, { status: 404 });

      const locked = body.locked === true;
      const plan = planSetLock(members, vendor_id, locked);
      if (plan.error) return Response.json({ error: plan.error }, { status: plan.status || 400 });

      const name = profileName(members, vendor_id);
      await writeDesign(entities, plan.patches);
      await auditDesign(
        entities,
        user,
        group_id,
        vendor_id,
        `Design ${locked ? 'locked' : 'unlocked'} for ${name} (group ${group_id})`,
        locked ? 'unlocked' : 'locked',
        locked ? 'locked' : 'unlocked'
      );

      return Response.json({ ok: true, group_id, vendor_id, design_locked: locked });
    }

    // ── MERGE EXISTING LOYALTY (optional, one-off) ────────────────────────
    if (action === 'merge_loyalty') {
      const group_id = String(body.group_id || '').trim();
      if (!group_id) return Response.json({ error: 'group_id is required.' }, { status: 400 });
      const members = await groupMembers(entities, group_id);
      if (members.length < 2) {
        return Response.json({ error: 'That group needs at least two members.' }, { status: 400 });
      }
      const memberIds = members.map((m: any) => String(m.vendor_id));
      const scope = group_id;

      const wallets = rowsOf(
        await entities.CustomerLoyalty.filter({ vendor_id: { $in: [scope, ...memberIds] } })
      );
      const byPerson = new Map<string, any[]>();
      for (const wallet of wallets) {
        const person = String(wallet.customer_user_id || '').trim();
        if (!person || wallet.merged_into) continue;
        const list = byPerson.get(person) || [];
        list.push(wallet);
        byPerson.set(person, list);
      }

      let merged = 0;
      let retired = 0;
      const now = new Date().toISOString();

      for (const [, list] of byPerson) {
        if (list.length < 2) continue;
        // A wallet already on the scope wins; otherwise the earliest one does, so
        // every run agrees on the same survivor.
        const preferred = list.find((w: any) => w.vendor_id === scope) || null;
        const sorted = [...list].sort((a: any, b: any) =>
          String(a.created_date || '').localeCompare(String(b.created_date || '')) ||
          String(a.id).localeCompare(String(b.id))
        );
        const survivor = preferred || sorted[0];
        const duplicates = list.filter((w: any) => w.id !== survivor.id);
        if (!duplicates.length) continue;

        // Survivor takes the pool key even when it started life under a member.
        await entities.CustomerLoyalty.update(survivor.id, { vendor_id: scope });

        for (const dup of duplicates) {
          // ONE guarded claim per duplicate: a concurrent merge can never sum
          // the same balance twice.
          const claim: any = await entities.CustomerLoyalty.updateMany(
            { id: dup.id, merged_into: { $exists: false } },
            { $set: { merged_into: survivor.id } }
          );
          if (Number(claim?.updated) !== 1) continue;

          const points = Number(dup.total_points) || 0;
          const lifetime = Number(dup.lifetime_points) || 0;
          const orders = Number(dup.total_orders) || 0;
          const spent = Number(dup.total_spent) || 0;
          if (points || lifetime || orders || spent) {
            await entities.CustomerLoyalty.updateMany(
              { id: survivor.id },
              {
                $inc: {
                  total_points: points,
                  lifetime_points: lifetime,
                  total_orders: orders,
                  total_spent: spent,
                },
              }
            );
          }
          if (points !== 0) {
            await entities.LoyaltyTransaction.create({
              vendor_id: scope,
              customer_phone: survivor.customer_phone || dup.customer_phone || '',
              transaction_type: 'adjusted',
              points_change: points,
              description: `Restaurant group merge — ${points} points moved from ${dup.vendor_id} into this account`,
              balance_after: 0,
            }).catch(() => null);
          }
          await entities.CustomerLoyalty.delete(dup.id).catch(() => null);
          retired += 1;
        }
        merged += 1;
      }

      return Response.json({ ok: true, group_id, customers_merged: merged, wallets_retired: retired, merged_at: now });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}

/** A member's display name, falling back to its vendor id. */
function profileName(members: any[], vendor_id: string): string {
  const member = (members || []).find((m: any) => String(m.vendor_id) === String(vendor_id));
  return member ? String(member.vendor_store_name || member.vendor_id) : String(vendor_id);
}