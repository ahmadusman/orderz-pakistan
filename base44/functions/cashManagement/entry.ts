import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';
import { jsPDF } from 'npm:jspdf@2.5.1';
import {
  sessionExpected, riderFloat, cashOnHand, varianceTolerance, businessDayStartFor, formatMoney,
  panelCashMovement, takeByKind, expectedDrawerCash, hasOvernightCash,
} from '../../shared/cashCompute.ts';
import { resolveSettings, parseRollover, businessDayWindow } from '../../shared/businessDay.ts';
import { creditOrderPoints } from '../../shared/loyaltyEngine.ts';

// Cash Management backend — the single writer for the cash ledger. Tills,
// sessions, movements and rider settlements are all created here so the
// figures stay consistent with the pure compute in shared/cashCompute. Nothing
// is ever deleted; corrections are reversing movements that reference the
// original, and both remain visible.

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const url = new URL(req.url);
    let body: any = {};
    try { body = await req.json(); } catch { body = {}; }
    const action: string = body.action || url.searchParams.get('action') || 'overview';

    const tz = user.vendor_timezone || 'UTC';
    const currency = user.vendor_currency || 'USD';
    const settings = user.day_end_settings;
    const actorName = user.full_name || user.email;

    // ── OVERVIEW — tills, open sessions with live expected, rider floats ──
    if (action === 'overview') {
      const [tills, sessions, movements, orders, riders] = await Promise.all([
        base44.entities.Till.filter({ vendor_id: user.id }),
        base44.entities.CashSession.filter({ vendor_id: user.id }, '-opened_at', 100),
        base44.entities.CashMovement.filter({ vendor_id: user.id }, '-created_date', 500),
        base44.entities.Order.filter({ vendor_id: user.id }, '-created_date', 500),
        base44.entities.DeliveryRider.filter({ vendor_id: user.id }),
      ]);

      const openSessions = sessions.filter((s: any) => s.status === 'open').map((s: any) => ({
        ...s,
        expected: sessionExpected(s, movements, orders, sessions).expected,
      }));

      const riderRows = riders.map((r: any) => {
        const f = riderFloat(r.id, orders, movements);
        const maxFloat = Number(r.max_rider_float) || 0;
        return {
          id: r.id, name: r.name, phone: r.phone, is_active: r.is_active,
          max_rider_float: maxFloat,
          ...f,
          overLimit: maxFloat > 0 && f.outstanding > maxFloat,
          // Outstanding from previous business days (cash held overnight).
          heldFromPreviousDays: hasOvernightCash(r.id, orders, movements, tz, settings),
        };
      }).filter((r: any) => r.expected > 0 || r.outstanding > 0 || r.returned > 0);

      const onHand = cashOnHand(sessions, movements, orders);

      // Strict-cash day take for the "Cash in today" card: the headline is
      // PHYSICAL cash only; card / online / other are reported separately,
      // never merged into the cash figure.
      const rollover = parseRollover(resolveSettings(settings).day_rollover_time);
      const win = businessDayWindow(new Date(), tz, rollover);
      const inToday = orders.filter((o: any) => {
        const t = new Date(o.created_date).getTime();
        return t >= win.start.getTime() && t < win.end.getTime();
      });
      const byKind = takeByKind(inToday);
      const drawer = expectedDrawerCash(orders, movements, win);

      return Response.json({
        tills, sessions, openSessions, riders: riderRows, movements,
        cashOnHand: onHand, currency, timezone: tz,
        cashToday: {
          expected: drawer.expected,
          cash: byKind.cash, card: byKind.card, online: byKind.online, other: byKind.other,
          business_day_start: win.start.toISOString(),
          business_day_end: win.end.toISOString(),
        },
      });
    }

    // ── OPEN SESSION ──
    if (action === 'openSession') {
      const { till_id, opening_float, note } = body;
      if (!till_id) return Response.json({ error: 'till_id required' }, { status: 400 });
      const tills = await base44.entities.Till.filter({ vendor_id: user.id, id: till_id });
      if (tills.length === 0) return Response.json({ error: 'Till not found' }, { status: 404 });
      const till = tills[0];
      if (till.is_active === false) return Response.json({ error: 'This till is inactive' }, { status: 400 });

      // One open session per till.
      const existing = await base44.entities.CashSession.filter({ vendor_id: user.id, till_id, status: 'open' });
      if (existing.length > 0) return Response.json({ error: 'This till already has an open session', sessionId: existing[0].id }, { status: 409 });

      const now = new Date();
      const bdStart = businessDayStartFor(now.getTime(), tz, settings);
      const bdEnd = businessDayWindow(now, tz, parseRollover(resolveSettings(settings).day_rollover_time)).end;

      // Default the opening float to the previous session's closing float.
      let defaultOpening = Number(opening_float);
      if ((opening_float === undefined || opening_float === null || opening_float === '') && !note) {
        const prev = await base44.entities.CashSession.filter({ vendor_id: user.id, till_id, status: 'closed' }, '-closed_at', 1);
        if (prev.length > 0) defaultOpening = Number(prev[0].closing_float) || 0;
      }
      if (defaultOpening === undefined || defaultOpening === null || isNaN(defaultOpening)) defaultOpening = 0;

      const session = await base44.entities.CashSession.create({
        vendor_id: user.id,
        till_id, till_name: till.name,
        status: 'open',
        opening_float: defaultOpening,
        opened_by_id: user.id,
        opened_by_name: actorName,
        opened_at: now.toISOString(),
        business_day_start: bdStart.toISOString(),
        business_day_end: bdEnd.toISOString(),
        notes: note || '',
      });
      return Response.json({ ok: true, session });
    }

    // ── RECORD MANUAL MOVEMENT (paid_in / payout / drop) ──
    // ── RECORD ORDER PAYMENT (Ops panel "Record a payment") ──────────────
    // The one money action that used to be a raw client-side Order update.
    // Routed here so the paid amount is derived SERVER-SIDE from the order
    // (total − succeeded refunds), never client-decided, and a CASH payment
    // posts to the cash ledger exactly like cash taken at a till: orders
    // created inside the open session's window are already counted as auto
    // cash sales (no movement — posting one would double-count); anything
    // older gets a paid_in CashMovement so the drawer reconciles at close.
    if (action === 'recordOrderPayment') {
      const { order_id, method } = body;
      // 'card' and 'bank_transfer' are non-cash recorded methods; anything else
      // (and anything unknown) is treated as physical cash.
      const pm = method === 'card' || method === 'bank_transfer' ? method : 'cash';
      if (!order_id) return Response.json({ error: 'order_id required' }, { status: 400 });
      const found = await base44.entities.Order.filter({ id: order_id });
      const order = found[0];
      if (!order || order.vendor_id !== user.id) return Response.json({ error: 'Order not found' }, { status: 404 });
      if (order.status === 'cancelled') return Response.json({ error: 'A cancelled order cannot be recorded as paid' }, { status: 400 });
      if (order.payment_status === 'refunded') return Response.json({ error: 'A refunded order cannot be recorded as paid' }, { status: 400 });
      if (order.payment_status === 'paid') return Response.json({ ok: true, order, movement: null, already_paid: true });
      const gross = Number(order.total_amount) || 0;
      const refunded = Math.min(Math.max(0, Number(order.refund_total) || 0), gross);
      const due = +(gross - refunded).toFixed(2);
      if (due <= 0) return Response.json({ error: 'Nothing is due on this order' }, { status: 400 });

      const updated = await base44.entities.Order.update(order_id, {
        payment_status: 'paid',
        payment_method: pm,
        // The server-derived truth of what was collected — payment_status
        // derives from this, never from a flag.
        amount_paid: due,
      });

      // C5: money just arrived at the counter, so the order earns its loyalty
      // now (deferred from creation). Idempotent — a prior credit (e.g. a POS
      // sale already credited by managePOSTerminal) is a no-op, and there is no
      // double credit. Best-effort: loyalty never blocks the payment.
      // NOTE: read from the full pre-fetched `order` — base44 .update() returns
      // only the patched fields, so `updated.customer_phone`/`.subtotal` would be
      // undefined and silently skip the credit. These fields are unchanged by the
      // payment write, so `order.*` is both correct and complete.
      try {
        if (order.customer_phone) {
          await creditOrderPoints(base44, {
            vendor_id: order.vendor_id,
            customer_phone: order.customer_phone,
            customer_user_id: order.customer_user_id || null,
            customer_name: order.customer_name,
            subtotal: Number(order.subtotal) || 0,
            order_id: order.id,
            order_number: order.order_number,
          });
        }
      } catch (_) { /* non-critical */ }

      let movement = null;
      if (pm === 'cash') {
        const sessions = await base44.entities.CashSession.filter({ vendor_id: user.id, status: 'open' });
        // Exactly-one-open-drawer rule, mirroring sessionExpected's
        // attribution: with zero or multiple drawers open we cannot know where
        // the cash landed, so no movement is guessed (the order itself still
        // shows in Day End's cash for its own window).
        if (sessions.length === 1) {
          const amount = panelCashMovement({ ...order, payment_method: pm, payment_status: 'paid' }, sessions[0]);
          if (amount) {
            movement = await base44.entities.CashMovement.create({
              vendor_id: user.id,
              session_id: sessions[0].id,
              till_id: sessions[0].till_id,
              till_name: sessions[0].till_name,
              type: 'paid_in',
              direction: 'in',
              amount,
              order_id,
              note: `Cash payment recorded on ${order.order_number || 'order'}`,
              actor_id: user.id,
              actor_name: actorName,
              business_day_start: sessions[0].business_day_start,
            });
          }
        }
      }
      return Response.json({ ok: true, order: updated, movement, due });
    }

    if (action === 'recordMovement') {
      const { session_id, type, amount, category, note, witness } = body;
      if (!session_id) return Response.json({ error: 'session_id required' }, { status: 400 });
      if (!['paid_in', 'payout', 'drop'].includes(type)) return Response.json({ error: 'Invalid movement type' }, { status: 400 });
      const amt = Number(amount);
      if (!isFinite(amt) || amt <= 0) return Response.json({ error: 'amount must be > 0' }, { status: 400 });
      if (type === 'payout' && !(note && String(note).trim())) return Response.json({ error: 'A note is required for payouts' }, { status: 400 });

      const sessions = await base44.entities.CashSession.filter({ vendor_id: user.id, id: session_id });
      if (sessions.length === 0) return Response.json({ error: 'Session not found' }, { status: 404 });
      const session = sessions[0];
      if (session.status !== 'open') return Response.json({ error: 'Session is closed' }, { status: 400 });

      const direction = type === 'paid_in' ? 'in' : 'out';
      const movement = await base44.entities.CashMovement.create({
        vendor_id: user.id,
        session_id, till_id: session.till_id, till_name: session.till_name,
        type, direction, amount: amt,
        category: category || '', note: note || '', witness: witness || '',
        actor_id: user.id, actor_name: actorName,
        business_day_start: session.business_day_start,
      });
      return Response.json({ ok: true, movement });
    }

    // ── CLOSE SESSION ──
    if (action === 'closeSession') {
      const { session_id, counted_cash, denomination_breakdown, variance_note, closing_float } = body;
      if (!session_id) return Response.json({ error: 'session_id required' }, { status: 400 });

      const sessions = await base44.entities.CashSession.filter({ vendor_id: user.id, id: session_id });
      if (sessions.length === 0) return Response.json({ error: 'Session not found' }, { status: 404 });
      const session = sessions[0];
      if (session.status !== 'open') return Response.json({ error: 'Session already closed' }, { status: 400 });

      const [movements, orders, allSessions] = await Promise.all([
        base44.entities.CashMovement.filter({ vendor_id: user.id }, '-created_date', 500),
        base44.entities.Order.filter({ vendor_id: user.id }, '-created_date', 500),
        base44.entities.CashSession.filter({ vendor_id: user.id }),
      ]);
      const calc = sessionExpected(session, movements, orders, allSessions);
      const counted = Number(counted_cash) || 0;
      const variance = counted - calc.expected;
      const tolerance = varianceTolerance(calc.expected, settings);
      const overTolerance = Math.abs(variance) > tolerance;
      if (overTolerance && !(variance_note && String(variance_note).trim())) {
        return Response.json({ error: 'A variance note is required for this cash difference', tolerance, variance, expected: calc.expected }, { status: 400 });
      }

      const bdEnd = businessDayWindow(new Date(session.opened_at), tz, parseRollover(resolveSettings(settings).day_rollover_time)).end;
      const updated = await base44.entities.CashSession.update(session_id, {
        status: 'closed',
        expected_balance: round2(calc.expected),
        auto_cash_sales: round2(calc.autoCashSales),
        counted_cash: counted,
        variance: round2(variance),
        variance_note: variance_note || '',
        denomination_breakdown: denomination_breakdown || {},
        closing_float: Number(closing_float) || 0,
        closed_by_id: user.id,
        closed_by_name: actorName,
        closed_at: new Date().toISOString(),
        business_day_end: bdEnd.toISOString(),
      });
      return Response.json({ ok: true, session: updated, expected: calc.expected, variance, tolerance, overTolerance });
    }

    // ── SETTLE RIDER CASH ──
    if (action === 'settleRider') {
      const { rider_id, session_id, amount_returned, note, write_off_amount, write_off_note } = body;
      if (!rider_id) return Response.json({ error: 'rider_id required' }, { status: 400 });
      const returned = Number(amount_returned) || 0;
      if (returned < 0) return Response.json({ error: 'amount must be >= 0' }, { status: 400 });

      const riders = await base44.entities.DeliveryRider.filter({ vendor_id: user.id, id: rider_id });
      if (riders.length === 0) return Response.json({ error: 'Rider not found' }, { status: 404 });
      const rider = riders[0];

      const [orders, movements] = await Promise.all([
        base44.entities.Order.filter({ vendor_id: user.id }, '-created_date', 500),
        base44.entities.CashMovement.filter({ vendor_id: user.id }, '-created_date', 500),
      ]);
      const f = riderFloat(rider_id, orders, movements);

      const created: any[] = [];
      let session: any = null;
      if (returned > 0) {
        if (session_id) {
          const sessions = await base44.entities.CashSession.filter({ vendor_id: user.id, id: session_id });
          if (sessions.length === 0) return Response.json({ error: 'Session not found' }, { status: 404 });
          session = sessions[0];
          if (session.status !== 'open') return Response.json({ error: 'Session is closed' }, { status: 400 });
        } else {
          // No till picked: only allowed when the vendor has NO open session —
          // otherwise the cash belongs in a drawer. The movement is recorded
          // session-less against the business day, the same pattern the
          // shortfall write-off below uses, so settling is never a dead end.
          const anyOpen = await base44.entities.CashSession.filter({ vendor_id: user.id, status: 'open' });
          if (anyOpen.length > 0) return Response.json({ error: 'session_id required to post returned cash to a till' }, { status: 400 });
        }
        if (returned > f.outstanding + 0.01) {
          return Response.json({ error: `Returned (${returned}) exceeds outstanding (${round2(f.outstanding)})` }, { status: 400 });
        }
        const m = await base44.entities.CashMovement.create({
          vendor_id: user.id, session_id: session_id || null, till_id: session?.till_id || null, till_name: session?.till_name || null,
          type: 'rider_settlement', direction: 'in', amount: returned,
          rider_id, rider_name: rider.name, note: note || '',
          actor_id: user.id, actor_name: actorName,
          business_day_start: session?.business_day_start || businessDayStartFor(Date.now(), tz, settings).toISOString(),
        });
        created.push(m);
      }

      const writeOff = Number(write_off_amount) || 0;
      if (writeOff > 0) {
        if (!(write_off_note && String(write_off_note).trim())) {
          return Response.json({ error: 'A reason is required to write off a shortfall' }, { status: 400 });
        }
        const bdStart = businessDayStartFor(Date.now(), tz, settings);
        const m = await base44.entities.CashMovement.create({
          vendor_id: user.id, session_id: null, till_id: null, till_name: null,
          type: 'rider_shortfall', direction: 'out', amount: writeOff,
          rider_id, rider_name: rider.name, note: write_off_note,
          actor_id: user.id, actor_name: actorName,
          business_day_start: bdStart.toISOString(),
        });
        created.push(m);
      }

      const f2 = riderFloat(rider_id, orders, [...movements, ...created]);
      return Response.json({ ok: true, movements: created, rider: { id: rider_id, name: rider.name, ...f2 } });
    }

    // ── REVERSE (CORRECT) A MOVEMENT — never delete ──
    if (action === 'reverseMovement') {
      const { movement_id, reason } = body;
      if (!movement_id) return Response.json({ error: 'movement_id required' }, { status: 400 });
      if (!(reason && String(reason).trim())) return Response.json({ error: 'A reason is required to reverse a movement' }, { status: 400 });
      const originals = await base44.entities.CashMovement.filter({ vendor_id: user.id, id: movement_id });
      if (originals.length === 0) return Response.json({ error: 'Movement not found' }, { status: 404 });
      const o = originals[0];
      if (o.reversal_of) return Response.json({ error: 'Cannot reverse a correction' }, { status: 400 });
      const direction = o.direction === 'in' ? 'out' : 'in';
      const correction = await base44.entities.CashMovement.create({
        vendor_id: user.id, session_id: o.session_id, till_id: o.till_id, till_name: o.till_name,
        type: 'correction', direction, amount: Number(o.amount) || 0,
        rider_id: o.rider_id, rider_name: o.rider_name,
        note: `Reversal of ${o.type}`,
        reversal_of: movement_id, reversal_reason: reason,
        actor_id: user.id, actor_name: actorName,
        business_day_start: o.business_day_start,
      });
      return Response.json({ ok: true, movement: correction });
    }

    // ── TILL CRUD ──
    if (action === 'saveTill') {
      const { id, name, is_active, drop_threshold, sort_order } = body;
      if (!name || !String(name).trim()) return Response.json({ error: 'name required' }, { status: 400 });
      if (id) {
        const updated = await base44.entities.Till.update(id, { name, is_active: is_active !== false, drop_threshold: Number(drop_threshold) || 0, sort_order: Number(sort_order) || 0 });
        return Response.json({ ok: true, till: updated });
      }
      const till = await base44.entities.Till.create({ vendor_id: user.id, name, is_active: is_active !== false, drop_threshold: Number(drop_threshold) || 0, sort_order: Number(sort_order) || 0 });
      return Response.json({ ok: true, till });
    }

    // ── MOVEMENT LOG (filtered) ──
    if (action === 'log') {
      const { till_id, type, rider_id, from, to } = body;
      let movements = await base44.entities.CashMovement.filter({ vendor_id: user.id }, '-created_date', 500);
      if (till_id) movements = movements.filter((m: any) => m.till_id === till_id);
      if (type) movements = movements.filter((m: any) => m.type === type);
      if (rider_id) movements = movements.filter((m: any) => m.rider_id === rider_id);
      if (from) { const f = new Date(from).getTime(); movements = movements.filter((m: any) => new Date(m.created_date).getTime() >= f); }
      if (to) { const t = new Date(to).getTime(); movements = movements.filter((m: any) => new Date(m.created_date).getTime() <= t); }
      return Response.json({ movements });
    }

    // ── SESSION PDF ──
    if (action === 'sessionPdf') {
      const recordId = body.session_id || url.searchParams.get('session_id');
      if (!recordId) return Response.json({ error: 'session_id required' }, { status: 400 });
      const sessions = await base44.entities.CashSession.filter({ vendor_id: user.id, id: recordId });
      if (sessions.length === 0) return Response.json({ error: 'Session not found' }, { status: 404 });
      const session = sessions[0];
      const [movements, orders, allSessions] = await Promise.all([
        base44.entities.CashMovement.filter({ vendor_id: user.id }, '-created_date', 500),
        base44.entities.Order.filter({ vendor_id: user.id }, '-created_date', 500),
        base44.entities.CashSession.filter({ vendor_id: user.id }),
      ]);
      const calc = sessionExpected(session, movements, orders, allSessions);
      const pdf = buildSessionPdf(session, calc, movements.filter((m: any) => m.session_id === session.id), user);
      const bytes = pdf.output('arraybuffer');
      const datePart = new Date(session.opened_at).toISOString().slice(0, 10);
      return new Response(bytes, {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="till_session_${datePart}.pdf"` },
      });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}

// hasOvernightCash lives in shared/cashCompute.ts (single source of truth) —
// imported below alongside the other cash figures.

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function buildSessionPdf(session: any, calc: any, movements: any[], user: any): jsPDF {
  const doc = new jsPDF();
  const currency = user.vendor_currency || 'USD';
  const tz = user.vendor_timezone || 'UTC';
  const money = (n: number | null) => formatMoney(currency, n);
  const ACCENT: [number, number, number] = [37, 99, 235];

  doc.setFontSize(18); doc.setTextColor(...ACCENT);
  doc.text(user.vendor_store_name || 'Till Session', 20, 20);
  doc.setFontSize(11); doc.setTextColor(0, 0, 0);
  doc.text(`Till: ${session.till_name || '—'}`, 20, 28);
  doc.setFontSize(9); doc.setTextColor(90, 90, 90);
  const f = (d: string, opts: any) => { try { return new Intl.DateTimeFormat(undefined, { timeZone: tz, ...opts }).format(new Date(d)); } catch { return new Date(d).toLocaleString(); } };
  doc.text(`Opened: ${f(session.opened_at, { dateStyle: 'short', timeStyle: 'short' })} by ${session.opened_by_name || '—'}`, 20, 34);
  if (session.closed_at) doc.text(`Closed: ${f(session.closed_at, { dateStyle: 'short', timeStyle: 'short' })} by ${session.closed_by_name || '—'}`, 20, 40);

  let y = 50;
  doc.setFontSize(13); doc.setTextColor(0, 0, 0); doc.text('Cash reconciliation', 20, y); y += 8;
  doc.setFontSize(10);
  const line = (label: string, val: string) => { doc.setTextColor(60, 60, 60); doc.text(label, 26, y); doc.setTextColor(0, 0, 0); doc.text(val, 110, y); y += 6; };
  line('Opening float', money(session.opening_float));
  line('Paid in / rider settlements', money(calc.manualIn));
  line('Paid out / drops', money(calc.manualOut));
  line('Auto cash sales', money(calc.autoCashSales));
  line('Expected cash', money(calc.expected));
  line('Counted cash', money(session.counted_cash));
  const v = Number(session.variance) || 0;
  doc.setTextColor(v > 0 ? 190 : v < 0 ? 40 : 0, v < 0 ? 40 : 0, 0);
  line('Variance', `${money(v)}${Math.abs(v) > 0.01 ? (v > 0 ? ' (over)' : ' (short)') : ''}`);
  doc.setTextColor(0, 0, 0);
  if (session.variance_note) { doc.setFontSize(9); doc.text('Note:', 26, y); const w = doc.splitTextToSize(session.variance_note, 160); doc.text(w, 50, y); y += w.length * 5 + 2; doc.setFontSize(10); }

  y += 4; doc.setFontSize(13); doc.text('Movements', 20, y); y += 7; doc.setFontSize(9);
  for (const m of movements) {
    if (y > 280) { doc.addPage(); y = 20; }
    const d = f(m.created_date, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const dir = m.direction === 'in' ? '+' : '-';
    doc.setTextColor(60, 60, 60);
    doc.text(`${d}  ${m.type}`, 22, y);
    doc.text(`${m.actor_name || '—'}`, 90, y);
    doc.setTextColor(m.direction === 'in' ? 0 : 190, m.direction === 'in' ? 0 : 40, 0);
    doc.text(`${dir}${money(m.amount)}`, 150, y);
    doc.setTextColor(60, 60, 60);
    y += 5;
    if (m.note) { doc.text(`  ${m.note}`, 26, y); y += 4; }
  }

  doc.setFontSize(8); doc.setTextColor(150, 150, 150);
  doc.text('This record is immutable. Corrections are separate reversing entries. — Powered by OrderFlow', 20, 290);
  return doc;
}