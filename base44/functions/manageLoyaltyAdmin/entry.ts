import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { readPage, readAll } from '../../shared/entityPaging.ts';
import {
  adjustMemberPoints,
  ledgerCsv,
  memberView,
  membersCsv,
  loyaltyStats,
} from '../../shared/loyaltyAdmin.ts';
import { reconcileLoyalty } from '../../shared/loyaltyReconcile.ts';
import { resolveGroupRole, loyaltyWriteDenial } from '../../shared/restaurantGroup.ts';
import { retierVendorWallets } from '../../shared/loyaltyTiers.ts';

// LOYALTY ADMIN API — the vendor back office for their loyalty program.
//
// WHY A FUNCTION: the members screen used to read the entire CustomerLoyalty
// collection into the browser, filter it there and reduce it there. Every list
// and every figure is now served from here in pages, so a store with 50,000
// members costs the same on the client as one with 50.
//
// SCOPE: every read and write is keyed by the caller's POOLING SCOPE
// (base44/shared/restaurantGroup.ts), never by the raw vendor id. A member of an
// admin-created Restaurant Group therefore sees the group's ONE member list,
// ledger, totals, program and reward catalog; a standalone store's scope IS its
// own vendor id, so its behaviour is byte-identical to before.
//
//   program       → the group's program (+ the caller's role)
//   save_program  → PRIMARY ONLY: update the program (creates it if missing)
//   rewards       → the group's reward catalog
//   save_reward   → PRIMARY ONLY: create/update one reward
//   delete_reward → PRIMARY ONLY: remove one reward
//   stats         → program totals (paged scan, server-side)
//   members       → one page of members, optional search, sorted by balance
//   ledger        → one page of transactions
//   adjust        → a manual points correction (ledger row included)
//   export        → CSV of every member or every ledger row
//   reconcile     → the cache-vs-ledger audit, optionally repairing
//
// WRITE PERMISSION: a grouped NON-primary member is refused a 403 here — the
// program belongs to the whole group and only its primary store configures it.
// The check is server-side, so bypassing the read-only screen gains nothing.
//
// ACCESS: the caller must be the vendor themselves, or a platform admin (who
// may act on any vendor via body.vendor_id — that is how admin "view as"
// works). A vendor can never read or change another store's members.

const MAX_EXPORT_ROWS = 20000;

// A brand-new program's defaults — the same values the settings screen used to
// create them with, now written server-side so a grouped primary's program can
// live under the group scope (which RLS forbids the browser from creating).
const DEFAULT_PROGRAM = {
  program_name: 'Loyalty Rewards',
  points_per_currency: 1,
  points_expiry_days: 365,
  minimum_order_amount: 0,
  welcome_bonus_points: 100,
  birthday_bonus_points: 50,
  is_active: false,
};

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Case-insensitive substring search without relying on regex flags (which the
 * entity query layer does not expose): each ASCII letter becomes a character
 * class, so "ali" matches "Alice" and "ALI". Phone searches ignore formatting —
 * "555 010" and "555010" both match the stored number.
 */
function searchPatterns(term: string): { name: string; phone: string } | null {
  const raw = String(term || '').trim();
  if (!raw) return null;

  const name = escapeRegex(raw).replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);
  const digits = raw.replace(/\D/g, '');
  return { name, phone: digits.length >= 2 ? digits : null };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || '').trim();

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const vendor_id = String(body?.vendor_id || user.id);
    if (user.role !== 'admin' && user.id !== vendor_id) {
      return Response.json({ error: 'You can only manage your own loyalty program.' }, { status: 403 });
    }

    // The pooling scope for this vendor — its group, or the vendor itself when
    // standalone. Resolved server-side from the store's own profile.
    const role = await resolveGroupRole(base44, vendor_id);
    const scope = role.scope_id || vendor_id;
    // An admin may always fix a program; a vendor only when it is the primary.
    const denial = user.role === 'admin' ? null : loyaltyWriteDenial(role);

    const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
    const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;
    const Program = base44.asServiceRole.entities.LoyaltyProgram;
    const Reward = base44.asServiceRole.entities.LoyaltyReward;
    const actor = { id: user.id, name: user.full_name || user.email || '' };

    // ── PROGRAM (read; created on first open by whoever may edit it) ───────
    if (action === 'program') {
      let program = rowsOf(await Program.filter({ vendor_id: scope }))[0] || null;
      if (!program && role.is_primary) {
        program = await Program.create({ vendor_id: scope, ...DEFAULT_PROGRAM });
      }
      return Response.json({ ok: true, program, role });
    }

    // ── PROGRAM SAVE (primary only) ────────────────────────────────────────
    if (action === 'save_program') {
      if (denial) return Response.json({ error: denial }, { status: 403 });

      const patch: any = { ...(body?.patch || {}) };
      // The scope key is never client-supplied.
      delete patch.vendor_id;
      delete patch.id;
      if (!Object.keys(patch).length) {
        return Response.json({ error: 'Nothing to save.' }, { status: 400 });
      }

      const existing = rowsOf(await Program.filter({ vendor_id: scope }))[0] || null;
      const program = existing
        ? await Program.update(existing.id, patch)
        : await Program.create({ vendor_id: scope, ...DEFAULT_PROGRAM, ...patch });

      // A saved ladder has to be applied to every wallet or the members list
      // keeps showing the old rung — over the POOLED membership.
      let retiered: number | null = null;
      if (patch.tiers) {
        const result = await retierVendorWallets(base44, { vendor_id: scope, program });
        retiered = Number(result?.changed) || 0;
      }

      return Response.json({ ok: true, program, retiered, role });
    }

    // ── REWARDS (read) ─────────────────────────────────────────────────────
    if (action === 'rewards') {
      const rewards = rowsOf(await Reward.filter({ vendor_id: scope }, '-created_date'));
      return Response.json({ ok: true, rewards, role });
    }

    // ── REWARD SAVE / DELETE (primary only) ────────────────────────────────
    if (action === 'save_reward') {
      if (denial) return Response.json({ error: denial }, { status: 403 });

      const reward: any = { ...(body?.reward || {}) };
      delete reward.vendor_id;
      delete reward.id;
      const reward_id = String(body?.reward_id || '').trim();

      if (!reward_id) {
        if (!String(reward.reward_name || '').trim()) {
          return Response.json({ error: 'A reward name is required.' }, { status: 400 });
        }
        const created = await Reward.create({ ...reward, vendor_id: scope });
        return Response.json({ ok: true, reward: created, role });
      }

      const existing = rowsOf(await Reward.filter({ id: reward_id }))[0] || null;
      if (!existing || String(existing.vendor_id) !== scope) {
        return Response.json({ error: 'That reward is not in your catalog.' }, { status: 404 });
      }
      const updated = await Reward.update(reward_id, reward);
      return Response.json({ ok: true, reward: updated, role });
    }

    if (action === 'delete_reward') {
      if (denial) return Response.json({ error: denial }, { status: 403 });

      const reward_id = String(body?.reward_id || '').trim();
      const existing = reward_id ? rowsOf(await Reward.filter({ id: reward_id }))[0] || null : null;
      if (!existing || String(existing.vendor_id) !== scope) {
        return Response.json({ error: 'That reward is not in your catalog.' }, { status: 404 });
      }
      await Reward.delete(reward_id);
      return Response.json({ ok: true, deleted: reward_id });
    }

    // ── TOTALS ─────────────────────────────────────────────────────────────
    if (action === 'stats') {
      const stats = await loyaltyStats(base44, scope);
      return Response.json({ ok: true, stats, role });
    }

    // ── MEMBERS (one page) ─────────────────────────────────────────────────
    if (action === 'members') {
      const query: any = { vendor_id: scope };
      const patterns = searchPatterns(body?.search);
      if (patterns) {
        query.$or = [
          { customer_name: { $regex: patterns.name } },
          ...(patterns.phone ? [{ customer_phone: { $regex: patterns.phone } }] : []),
        ];
      }
      const page = await readPage(Wallet, query, {
        cursor: body?.cursor || null,
        limit: body?.limit || 50,
        sort: '-total_points',
      });
      return Response.json({
        ok: true,
        items: page.items.map(memberView),
        next_cursor: page.next,
        has_more: page.has_more,
        role,
      });
    }

    // ── LEDGER (one page) ──────────────────────────────────────────────────
    if (action === 'ledger') {
      const page = await readPage(
        Ledger,
        { vendor_id: scope },
        { cursor: body?.cursor || null, limit: body?.limit || 50, sort: '-created_date' },
      );
      return Response.json({
        ok: true,
        items: page.items,
        next_cursor: page.next,
        has_more: page.has_more,
        role,
      });
    }

    // ── ADJUST / REFUND POINTS ─────────────────────────────────────────────
    if (action === 'adjust') {
      const result = await adjustMemberPoints(base44, {
        wallet_id: body?.wallet_id,
        points_change: body?.points_change,
        reason: body?.reason,
        note: body?.note,
        actor,
      });
      if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
      return Response.json({
        ok: true,
        balance_after: result.balance_after,
        points_change: result.points_change,
      });
    }

    // ── CSV EXPORT ─────────────────────────────────────────────────────────
    if (action === 'export') {
      const kind = body?.kind === 'ledger' ? 'ledger' : 'members';
      if (kind === 'ledger') {
        const { items } = await readAll(
          Ledger,
          { vendor_id: scope },
          { max: MAX_EXPORT_ROWS, sort: '-created_date' },
        );
        return Response.json({
          ok: true,
          kind,
          filename: `loyalty-ledger-${scope}.csv`,
          rows: items.length,
          csv: ledgerCsv(items),
        });
      }
      const { items } = await readAll(
        Wallet,
        { vendor_id: scope },
        { max: MAX_EXPORT_ROWS, sort: '-total_points' },
      );
      return Response.json({
        ok: true,
        kind,
        filename: `loyalty-members-${scope}.csv`,
        rows: items.length,
        csv: membersCsv(items),
      });
    }

    // ── RECONCILIATION (report, or the opt-in repair) ──────────────────────
    if (action === 'reconcile') {
      const report = await reconcileLoyalty(base44, {
        vendor_id: scope,
        mode: body?.mode === 'repair' ? 'repair' : 'report',
        limit: body?.limit,
        actor,
      });
      return Response.json({ ok: true, ...report });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('manageLoyaltyAdmin error:', error);
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}