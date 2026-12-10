import { businessDayWindow, parseRollover, resolveSettings } from './businessDay.ts';
import { sessionExpected } from './cashCompute.ts';

// POS till-session bridge, shared by managePOSTerminal's till login.
//
// The running POS is a cash drawer, so a till login IS a session start: this
// ensures the terminal exists as a Till (one per terminal, matched by name)
// and that it has an open CashSession for the CURRENT business day. Without
// this, rider settlement and the cash module have no till to post against
// while the POS is running, and Day End sees no drawer for the POS's cash
// sales.
//
// A POS till is never logged out, so its session used to stay open across
// business days forever. Rollover is now handled here: any open session from
// a PREVIOUS business day is auto-closed when the till next logs in — with
// its expected balance computed canonically (sessionExpected) and the cash
// carried forward as the next session's opening float (no physical count was
// taken, so variance is 0 by carry, never a fabricated count).
//
// Never throws on its own behalf — the caller wraps it best-effort so a
// cash-module failure can never block a till login.
export function staleOpenSessions(openSessions: any[], todayBusinessDayStartMs: number): any[] {
  return (openSessions || []).filter((s: any) => {
    const t = s.business_day_start
      ? new Date(s.business_day_start).getTime()
      : new Date(s.opened_at).getTime();
    return isFinite(t) && t < todayBusinessDayStartMs;
  });
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

// The one auto-close write, shared by the till-login bridge and the nightly
// day-end sweep. Closes a previous-day session with its canonically computed
// expected balance: no physical count was taken, so variance is 0 by carry and
// the drawer's cash becomes the next session's opening float (closing_float).
export async function autoCloseSession(
  base44: any,
  s: any,
  calc: { expected: number; autoCashSales: number },
  closedByName: string,
  note: string
): Promise<void> {
  const expected = round2(calc.expected);
  await base44.asServiceRole.entities.CashSession.update(s.id, {
    status: 'closed',
    expected_balance: expected,
    auto_cash_sales: round2(calc.autoCashSales),
    counted_cash: expected,
    variance: 0,
    variance_note: note,
    closing_float: expected,
    closed_by_id: null,
    closed_by_name: closedByName,
    closed_at: new Date().toISOString(),
  });
}

export async function ensurePosTillSession(
  base44: any,
  terminal: any,
  vendor: any
): Promise<void> {
  const tillName = terminal.terminal_name || 'POS Till';
  const tills = await base44.asServiceRole.entities.Till.filter({
    vendor_id: terminal.vendor_id,
  });
  let till: any = tills.find((t: any) => t.name === tillName);
  if (!till) {
    till = await base44.asServiceRole.entities.Till.create({
      vendor_id: terminal.vendor_id,
      name: tillName,
      is_active: true,
      drop_threshold: 0,
      sort_order: 0,
    });
  }

  const rollover = parseRollover(resolveSettings(vendor?.day_end_settings).day_rollover_time);
  const tz = vendor?.vendor_timezone || 'UTC';
  const bd = businessDayWindow(new Date(), tz, rollover);

  // Cash carried forward from a previous-day session closed below.
  let carry = 0;

  const open = await base44.asServiceRole.entities.CashSession.filter({
    vendor_id: terminal.vendor_id,
    till_id: till.id,
    status: 'open',
  });
  if (open.length > 0) {
    const stale = staleOpenSessions(open, bd.start.getTime());
    if (stale.length === 0) return; // today's session already running

    // Close every previous-day session, carrying its expected cash forward.
    const [movements, orders, allSessions] = await Promise.all([
      base44.asServiceRole.entities.CashMovement.filter(
        { vendor_id: terminal.vendor_id }, '-created_date', 500
      ),
      base44.asServiceRole.entities.Order.filter(
        { vendor_id: terminal.vendor_id }, '-created_date', 500
      ),
      base44.asServiceRole.entities.CashSession.filter({ vendor_id: terminal.vendor_id }),
    ]);
    for (const s of stale) {
      const calc = sessionExpected(s, movements, orders, allSessions);
      carry = calc.expected;
      await autoCloseSession(
        base44,
        s,
        calc,
        'POS till (auto)',
        'Auto-closed at business-day rollover: the POS till stayed logged in across days and no physical count was taken; cash carried to the next session.'
      );
    }
  }

  // Fresh session for the current business day. Opening float: the carried
  // cash when a stale session was just closed, else the till's own last
  // closing float, else 0.
  let openingFloat = 0;
  if (carry) {
    openingFloat = carry;
  } else if (open.length === 0) {
    const prev = await base44.asServiceRole.entities.CashSession.filter(
      { vendor_id: terminal.vendor_id, till_id: till.id, status: 'closed' },
      '-closed_at', 1
    );
    if (prev.length > 0) openingFloat = Number(prev[0].closing_float) || 0;
  }

  await base44.asServiceRole.entities.CashSession.create({
    vendor_id: terminal.vendor_id,
    till_id: till.id,
    till_name: till.name,
    status: 'open',
    opening_float: openingFloat,
    opened_by_id: null,
    opened_by_name: terminal.terminal_name || 'POS Terminal',
    opened_at: new Date().toISOString(),
    business_day_start: bd.start.toISOString(),
    business_day_end: bd.end.toISOString(),
    notes: 'Opened automatically when the POS till logged in',
  });
}