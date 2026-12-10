import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { accrueBirthdayBonuses } from '../../shared/loyaltyBonuses.ts';

// LOYALTY BIRTHDAY BONUSES — the scheduled run (base44/workflows/Loyalty
// Birthday Bonuses.jsonc calls this daily), plus a manual backfill for an admin.
//
// Every wallet whose birthday is today (in its vendor's own timezone) is credited
// the program's birthday_bonus_points ONCE PER YEAR: CustomerLoyalty
// .birthday_bonus_year is claimed with one conditional updateMany before any
// points move, so a re-run — or two runs overlapping — credits nothing twice.
//
// Admin-only, like the expiry sweep: the workflow runs as its creator (an admin)
// and nothing else may move balances here. The sweep pages wallets server-side,
// so no collection is ever pulled into a single request.
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });

    const summary = await accrueBirthdayBonuses(base44, {
      vendor_id: typeof body?.vendor_id === 'string' && body.vendor_id ? body.vendor_id : null,
      // Evaluation clock — shifts which day is "today"; it can never credit a
      // wallet twice for the same year.
      now_ms: Number(body?.now_ms) > 0 ? Number(body.now_ms) : undefined,
      max_wallets: Number(body?.max_wallets) || 2000,
    });

    return Response.json({ ok: true, ...summary });
  } catch (error) {
    console.error('accrueBirthdayBonuses error:', error);
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}