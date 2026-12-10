import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { businessDayWindow, parseRollover, resolveSettings } from '../../shared/businessDay.ts';
import { sessionExpected } from '../../shared/cashCompute.ts';
import { staleOpenSessions, autoCloseSession } from '../../shared/posTillSession.ts';

// Nightly day-end sweep — invoked by the "Day End Session Close" workflow on an
// hourly schedule. Forces every open till session whose business day has ENDED
// (per that vendor's own rollover time + timezone) to close, so a session never
// carries over into the next business day.
//
// Each vendor's business day ends at ITS rollover wall time (default 04:00 in
// the vendor's timezone), so there is no single clock hour that is "end of day"
// for everyone: the hourly sweep closes each vendor's sessions within an hour
// of their own day end.
//
// Safe by construction — the function only ever closes sessions from a PREVIOUS
// business day (staleOpenSessions). Today's running session is never touched.
// The close reuses the canonical auto-close write (autoCloseSession): expected
// balance computed from the shared cash compute, variance 0 by carry, and the
// drawer's cash left as the next session's opening float — exactly what the
// till login already did, so cash is never lost or double-counted.
export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const open = await base44.asServiceRole.entities.CashSession.filter({ status: 'open' });
    if (!open || open.length === 0) {
      return Response.json({ success: true, closed: 0, details: [] });
    }

    // Group open sessions by vendor so each vendor is judged on its own clock.
    const byVendor = new Map<string, any[]>();
    for (const s of open) {
      const vid = s.vendor_id || 'unknown';
      if (!byVendor.has(vid)) byVendor.set(vid, []);
      byVendor.get(vid).push(s);
    }

    const details: any[] = [];
    for (const [vendorId, sessions] of byVendor) {
      const vendor = await base44.asServiceRole.entities.User.get(vendorId).catch(() => null);
      const rollover = parseRollover(resolveSettings(vendor?.day_end_settings).day_rollover_time);
      const tz = vendor?.vendor_timezone || 'UTC';
      const bd = businessDayWindow(new Date(), tz, rollover);

      const stale = staleOpenSessions(sessions, bd.start.getTime());
      if (stale.length === 0) continue; // vendor's day is still running

      const [movements, orders, allSessions] = await Promise.all([
        base44.asServiceRole.entities.CashMovement.filter({ vendor_id: vendorId }, '-created_date', 500),
        base44.asServiceRole.entities.Order.filter({ vendor_id: vendorId }, '-created_date', 500),
        base44.asServiceRole.entities.CashSession.filter({ vendor_id: vendorId }),
      ]);

      for (const s of stale) {
        const calc = sessionExpected(s, movements, orders, allSessions);
        await autoCloseSession(
          base44,
          s,
          calc,
          'Day End (auto)',
          'Auto-closed by the nightly day-end sweep: the business day ended and no physical count was taken; the drawer cash carries as the next session\'s opening float.'
        );
        details.push({ session_id: s.id, vendor_id: vendorId, till_id: s.till_id, expected: calc.expected });
      }
    }

    return Response.json({ success: true, closed: details.length, details });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}