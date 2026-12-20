// Pure cash-management compute. No state, no SDK — safe in the Deno backend and
// (mirrored) the Vite frontend. Every figure here derives from movement records
// and order records; nothing is cached, so cash figures in Day End, Analytics
// and the Cash module always agree.
//
// COLLECTED BASIS: cash figures count what was ACTUALLY COLLECTED on each cash
// order (amount_paid), not the order total. A short COD collection therefore
// never inflates expected cash, cash revenue or a rider's float — the gap lives
// on the order (cod_shortfall), never on the rider or the drawer.
//
// A till session's expected cash = opening float + in-movements - out-movements
// + cash sales from orders that fall in the session's open window AND are
// unambiguously attributable (exactly one session was open at the order time).
// When multiple tills are open at once we cannot know which drawer a sale landed
// in, so those sales stay unattributed rather than being guessed — the Day End
// combined view adds them back so the total still reconciles.

import { businessDayWindow, parseRollover, resolveSettings, formatMoney } from './businessDay.ts';

// ── PAYMENT KIND — the ONE mapping every surface uses ────────────────────
// 'cash'   = money PHYSICALLY handed over: till cash and cash-on-delivery.
// 'card'   = a card presented in person: POS card, card-on-delivery, terminal
//            cards. A rider taking a card at the door carries NO cash — it
//            never enters a rider float or the drawer.
// 'online' = money settled remotely: Stripe, PayPal, wallets, gift cards,
//            bank transfers.
// 'other'  = anything unrecognised. Never counted as cash.
export function paymentMethodKind(pm: any): 'cash' | 'card' | 'online' | 'other' {
  const p = String(pm == null ? 'cash' : pm).trim().toLowerCase();
  // Udhaar is cash-kind for the money ACTUALLY COLLECTED: amount_paid is the
  // part paid at the till (0 when the whole sale is on credit) and the rest is
  // a receivable, not a tender. Every figure below reads amount_paid, so a
  // credit sale contributes exactly the cash the drawer received.
  if (p === 'cash' || p === 'cod' || p === 'cash_on_delivery' || p === 'credit') return 'cash';
  if (p === 'card' || p === 'card_on_delivery' || p === 'credit_card' || p === 'card_terminal' || p === 'moneris') return 'card';
  if (p === 'stripe' || p === 'paypal' || p === 'gift_card' || p === 'giftcard' || p === 'bank_transfer' || p === 'bank' || p === 'bank_debit' || p === 'sadapay' || p === 'nayapay' || p === 'keenu') return 'online';
  return 'other';
}

export function isPhysicalCash(pm: any): boolean {
  return paymentMethodKind(pm) === 'cash';
}

// A POS split payment (cash + card in one sale) is physically cash only for
// the cash slice recorded on order.split_payment.cash — never the whole sale.
export function isCashSaleSplit(o: any): boolean {
  return !!o && String(o.payment_method || '').toLowerCase() === 'split'
    && (Number(o.split_payment?.cash) || 0) > 0;
}

export function isCashOrder(o: any): boolean {
  return isPhysicalCash(o?.payment_method) && o.status !== 'cancelled' && o.payment_status !== 'refunded';
}

// Net take of ANY non-cancelled order on the collected basis (what was
// collected minus succeeded refunds) — the basis for the non-cash breakdown.
export function kindNet(o: any): number {
  if (!o || o.status === 'cancelled') return 0;
  const gross = Number(o.total_amount) || 0;
  const collected = Math.min(amountPaidOf(o), gross);
  return collected - Math.min(Math.max(0, Number(o.refund_total) || 0), collected);
}

// Day take bucketed by payment kind. Cash = strictly physical (incl. a split
// sale's cash slice); card / online / other are reported separately and never
// merged into the cash figure.
export function takeByKind(orders: any[]) {
  const out = { cash: 0, card: 0, online: 0, other: 0 };
  for (const o of orders || []) {
    if (!o || o.status === 'cancelled') continue;
    if (isCashSaleSplit(o)) {
      const cashPart = Math.min(Number(o.split_payment.cash) || 0, kindNet(o));
      out.cash += cashPart;
      out.card += Math.max(0, kindNet(o) - cashPart);
      continue;
    }
    out[paymentMethodKind(o.payment_method)] += kindNet(o);
  }
  return out;
}

// Expected DRAWER cash for a business-day window — the canonical Day End cash
// line: strictly physical cash collected in the window minus cash still out
// with riders (floats span days, so they derive from ALL orders).
export function expectedDrawerCash(orders: any[], movements: any[], win?: { start: Date; end: Date } | null) {
  const inWin = win
    ? (orders || []).filter((o: any) => {
        const t = new Date(o.created_date).getTime();
        return t >= win.start.getTime() && t < win.end.getTime();
      })
    : (orders || []);
  const cashTotal = takeByKind(inWin).cash;
  let unreturned = 0;
  const riderIds = new Set<string>();
  for (const o of orders || []) if (o.delivery_rider_id) riderIds.add(o.delivery_rider_id);
  for (const rid of riderIds) {
    const f = riderFloat(rid, orders, movements);
    if (f.outstanding > 0) unreturned += f.outstanding;
  }
  return { cashTotal, unreturned, expected: cashTotal - unreturned };
}

// Money actually collected on an order. amount_paid is the truth; orders
// written before the field existed fall back to their legacy payment_status
// (paid → the total, anything else → nothing). Every money decision that
// should follow the cash — cashNet, refund caps, "amount paid" displays —
// reads through this so pre- and post-migration orders behave identically.
export function amountPaidOf(o: any): number {
  if (o && o.amount_paid != null) return Math.max(0, Number(o.amount_paid) || 0);
  return o?.payment_status === 'paid' ? (Number(o.total_amount) || 0) : 0;
}

// payment_status derivation — the ONLY rule. Never derive it from a boolean.
// 0 → pending, 0 < paid < total → partial, ≥ total → paid.
export function derivePaymentStatus(amountPaid: number, total: number): 'pending' | 'partial' | 'paid' {
  const paid = Math.max(0, Number(amountPaid) || 0);
  const tot = Math.max(0, Number(total) || 0);
  if (paid <= 0) return 'pending';
  if (tot > 0 && paid < tot - 0.005) return 'partial';
  return 'paid';
}

// Net expected cash for one session. `movements` are all of the vendor's
// movements (filtered by session_id inside); `orders` all vendor orders;
// `allSessions` every session (to decide attribution).
export function sessionExpected(session: any, movements: any[], orders: any[], allSessions: any[]) {
  const opening = Number(session.opening_float) || 0;
  let manualIn = 0;
  let manualOut = 0;
  for (const m of movements) {
    if (m.session_id !== session.id) continue;
    const amt = Number(m.amount) || 0;
    if (m.direction === 'in') manualIn += amt;
    else manualOut += amt;
  }
  const openedAt = new Date(session.opened_at).getTime();
  const closedAt = session.closed_at ? new Date(session.closed_at).getTime() : Date.now();
  let autoCashSales = 0;
  let unattributed = 0;
  for (const o of orders) {
    if (!isCashOrder(o)) continue;
    const t = new Date(o.created_date).getTime();
    if (t < openedAt || t > closedAt) continue;
    const openAtT = allSessions.filter((s) => {
      const so = new Date(s.opened_at).getTime();
      const sc = s.closed_at ? new Date(s.closed_at).getTime() : Infinity;
      return t >= so && t <= sc;
    });
    if (openAtT.length === 1 && openAtT[0].id === session.id) {
      autoCashSales += Number(o.total_amount) || 0;
    } else if (openAtT.length > 1) {
      unattributed += Number(o.total_amount) || 0;
    }
  }
  const expected = opening + manualIn - manualOut + autoCashSales;
  return { opening, manualIn, manualOut, autoCashSales, unattributed, expected };
}

// Outstanding rider float = cash COLLECTED on COD orders assigned to the rider
// (not cancelled/refunded) minus cash returned via settlements minus
// shortfalls explicitly written off with a note. Never auto-writes-off a
// shortfall. The rider owes what they collected — a short collection lowers
// the expected figure itself, and refund adjustments (rider_settlement 'out'
// movements written by the refund path) are NOT counted as returned here:
// cashNet already nets refunds inside `expected`, so counting them again
// would double-deduct against the rider.
export function riderFloat(riderId: string, orders: any[], movements: any[]) {
  let expected = 0;
  let deliveries = 0;
  for (const o of orders) {
    if (o.delivery_rider_id !== riderId) continue;
    if (!isCashOrder(o)) continue;
    expected += cashNet(o);
    deliveries++;
  }
  let returned = 0;
  let writtenOff = 0;
  for (const m of movements) {
    if (m.rider_id !== riderId) continue;
    if (m.type === 'rider_settlement' && m.direction !== 'out') returned += Number(m.amount) || 0;
    if (m.type === 'rider_shortfall') writtenOff += Number(m.amount) || 0;
  }
  const outstanding = expected - returned - writtenOff;
  return { expected, returned, writtenOff, outstanding, deliveries };
}

// Canonical net cash value of one cash order: money actually collected
// (amount_paid, capped at the total) minus SUCCEEDED refunds (capped at the
// collected amount; fully-refunded orders are excluded by isCashOrder).
// Every cash figure — rider floats, Day End expected cash, Cash Management —
// routes through this so they cannot drift. A short COD collection therefore
// counts only the cash that came in; the customer's shortfall never lands on
// the rider or the drawer here.
export function cashNet(o: any): number {
  if (!o || o.status === 'cancelled') return 0;
  const gross = Number(o.total_amount) || 0;
  const collected = Math.min(amountPaidOf(o), gross);
  const refund = Math.min(Math.max(0, Number(o.refund_total) || 0), collected);
  // A split sale's physical cash is only its recorded cash slice.
  if (isCashSaleSplit(o)) return Math.min(Math.max(0, Number(o.split_payment.cash) || 0), collected - refund);
  if (!isPhysicalCash(o.payment_method)) return 0;
  return collected - refund;
}

// Σ cashNet over a list — the Day End "expected till cash" basis. total_amount
// already includes delivery fees, so callers must never add delivery fees on
// top of this figure.
export function netCashSales(orders: any[]): number {
  let sum = 0;
  for (const o of orders || []) sum += cashNet(o);
  return Math.round(sum * 100) / 100;
}

// Ledger decision for a cash payment recorded on an order AFTER it was created
// (Ops panel "Record a payment", cashManagement recordOrderPayment). A session's
// auto cash sales only see orders created inside the session window, so cash
// taken today on an older order would sit in the drawer with no expected figure
// — counted variance at close would be wrong. Returns the paid-in movement
// amount that reconciles the drawer, or null when the session's auto cash sales
// already count the order (created inside the window — a movement there would
// double-count). Card payments never take cash: no movement.
export function panelCashMovement(order: any, session: any): number | null {
  if (!order || !session) return null;
  if (!isCashOrder(order)) return null;
  const openedAt = new Date(session.opened_at).getTime();
  if (new Date(order.created_date).getTime() >= openedAt) return null;
  const amt = cashNet(order);
  return amt > 0 ? amt : null;
}

// Per-rider derived floats for a whole roster. The legacy cash_in_hand counter
// is display state only — money math always derives from orders − settlements
// − write-offs via riderFloat.
export function riderFloats(riders: any[], orders: any[], movements: any[]) {
  return (riders || []).map((r) => ({
    id: r.id,
    name: r.name || "—",
    ...riderFloat(r.id, orders, movements),
  }));
}

// A rider is "holding cash overnight" if they have UNSETTLED float from orders
// whose business day is before the current business day. Same collected basis
// as riderFloat: expected counts what the rider actually COLLECTED (cashNet,
// not the order total), and returned counts rider_settlement 'in' movements
// plus rider_shortfall write-offs only — never a settlement direction 'out'.
// An over-settled rider (returned > expected) holds nothing, so the flag is
// simply false rather than a stale positive.
export function hasOvernightCash(riderId: string, orders: any[], movements: any[], tz: string, settings?: any): boolean {
  const nowBd = businessDayStartFor(Date.now(), tz, settings).getTime();
  let expected = 0;
  for (const o of orders) {
    if (o.delivery_rider_id !== riderId) continue;
    if (!isCashOrder(o)) continue;
    if (businessDayStartFor(new Date(o.created_date).getTime(), tz, settings).getTime() >= nowBd) continue;
    expected += cashNet(o);
  }
  let returned = 0;
  for (const m of movements) {
    if (m.rider_id !== riderId) continue;
    if (m.type === "rider_settlement" && m.direction !== "out") returned += Number(m.amount) || 0;
    if (m.type === "rider_shortfall") returned += Number(m.amount) || 0;
  }
  return expected - returned > 0.01;
}

// Total cash the vendor currently holds, derived from ORDERS + MOVEMENTS only —
// never from till sessions, so a vendor running without sessions still gets the
// true figure and the number reconciles with Day End's cash line on the same
// data: drawer = physical cash collected minus floats still out with riders.
export function cashOnHand(sessions: any[], movements: any[], orders: any[]) {
  void sessions;
  const drawer = expectedDrawerCash(orders, movements);
  return { tillCash: drawer.expected, riderCash: drawer.unreturned, total: drawer.expected + drawer.unreturned };
}

export function varianceTolerance(expected: number, settings?: any): number {
  const s = resolveSettings(settings);
  return Math.min(Math.abs(expected) * (s.cash_tolerance_pct / 100), s.cash_tolerance_flat);
}

// Business-day start (UTC instant) for a given moment, per vendor rollover+tz.
export function businessDayStartFor(instantMs: number, tz: string, settings?: any): Date {
  const s = resolveSettings(settings);
  const rollover = parseRollover(s.day_rollover_time);
  return businessDayWindow(new Date(instantMs), tz || 'UTC', rollover).start;
}

export { formatMoney };