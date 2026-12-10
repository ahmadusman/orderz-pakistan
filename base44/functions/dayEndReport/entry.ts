import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';
import { jsPDF } from 'npm:jspdf@2.5.1';
import { computeDayEnd, sanitizable } from '../../shared/dayEndCompute.ts';
import { resolveSettings, parseRollover, businessDayWindow, localWallToInstant, formatMoney } from '../../shared/businessDay.ts';

// Day End close-out: compute a live preview, freeze an immutable record on close,
// and regenerate the PDF from the frozen record. All figures derive from order
// records inside the vendor's business-day window (timezone + rollover aware).

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const method = req.method.toUpperCase();
    const url = new URL(req.url);
    let body: any = {};
    try { body = await req.json(); } catch { body = {}; }
    const action: string = body.action || url.searchParams.get('action') || 'compute'; // compute | close | pdf

    // ── COMPUTE — live preview of the current (or requested) business day ──
    if (action === 'compute') {
      // A bare YYYY-MM-DD selects the business day that STARTS on that
      // calendar date — anchored at the vendor's rollover time in their own
      // timezone, never midnight UTC (which would slice the previous
      // evening's trade into the wrong day). Full ISO timestamps pass
      // through untouched for exact history lookups.
      const rawDate = body.date || url.searchParams.get('date');
      let targetDayStart: Date | undefined;
      if (rawDate) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(rawDate))) {
          const [y, m, d] = String(rawDate).split('-').map(Number);
          const tz = user.vendor_timezone || 'UTC';
          const rollover = parseRollover(resolveSettings(user.day_end_settings).day_rollover_time);
          targetDayStart = new Date(localWallToInstant(tz, y, m, d, rollover.hour, rollover.minute));
        } else {
          targetDayStart = new Date(rawDate);
        }
      }
      const payload = await computeDayEnd(base44, {
        vendorId: user.id,
        now: new Date(),
        timezone: user.vendor_timezone || 'UTC',
        currency: user.vendor_currency || 'USD',
        settings: user.day_end_settings,
        rates: (user as any).aggregator_commission_rates, // ONE rates registry (shared with Order Sources)
        targetDayStart,
      });
      // Has this business day already been closed?
      let alreadyClosedId: string | null = null;
      try {
        const existing = await base44.entities.DayEndRecord.filter({
          vendor_id: user.id, business_day_start: payload.businessDayStart, status: 'closed',
        });
        if (existing.length > 0) alreadyClosedId = existing[0].id;
      } catch {}
      return Response.json({ ...sanitizable(payload), alreadyClosedId });
    }

    // ── CLOSE (POST) — freeze an immutable record ──
    if (action === 'close') {
      const { counted_cash, opening_float, closing_float, variance_notes, businessDayStart } = body;
      if (businessDayStart === undefined) return Response.json({ error: 'businessDayStart required' }, { status: 400 });

      // Recompute at close time so the frozen record matches the live data.
      const payload = await computeDayEnd(base44, {
        vendorId: user.id,
        now: new Date(),
        timezone: user.vendor_timezone || 'UTC',
        currency: user.vendor_currency || 'USD',
        settings: user.day_end_settings,
        rates: (user as any).aggregator_commission_rates, // ONE rates registry (shared with Order Sources)
        targetDayStart: new Date(businessDayStart),
      });

      // Prevent double-close of the same business day.
      try {
        const existing = await base44.entities.DayEndRecord.filter({
          vendor_id: user.id, business_day_start: payload.businessDayStart, status: 'closed',
        });
        if (existing.length > 0) {
          return Response.json({ error: 'This business day is already closed', recordId: existing[0].id }, { status: 409 });
        }
      } catch {}

      const settings = resolveSettings(user.day_end_settings);
      const expectedCash = payload.cash.expectedCash;
      const counted = Number(counted_cash) || 0;
      const opening = Number(opening_float) || 0;
      const variance = counted - (expectedCash + opening);
      const tolerancePct = settings.cash_tolerance_pct;
      const toleranceFlat = settings.cash_tolerance_flat;
      const tolerance = Math.min(Math.abs(expectedCash + opening) * (tolerancePct / 100), toleranceFlat);
      const overShort = variance > 0 ? 'over' : variance < 0 ? 'short' : 'none';
      const withinTolerance = Math.abs(variance) <= tolerance;
      const requiresNote = !withinTolerance;
      if (requiresNote && !(variance_notes && String(variance_notes).trim())) {
        return Response.json({ error: 'A variance note is required for this cash difference', tolerance, variance }, { status: 400 });
      }

      const cashReconciliation = {
        expectedCash, opening_float: opening, counted_cash: counted,
        variance, variance_pct: (expectedCash + opening) > 0 ? (variance / (expectedCash + opening)) * 100 : 0,
        tolerance, over_short: overShort, withinTolerance, requiresNote,
        riders: payload.cash.riders, unreturnedRiderCash: payload.cash.unreturnedRiderCash,
        closing_float: Number(closing_float) || 0,
        notes: variance_notes || '',
      };

      const record = await base44.entities.DayEndRecord.create({
        vendor_id: user.id,
        business_date: payload.businessDate,
        business_day_start: payload.businessDayStart,
        business_day_end: payload.businessDayEnd,
        currency: payload.currency,
        timezone: payload.timezone,
        summary: payload.summary,
        tips_total: payload.summary?.deductions?.tips ?? 0,
        cash_reconciliation: cashReconciliation,
        closed_by_id: user.id,
        closed_by_name: user.full_name || user.email,
        closed_at: new Date().toISOString(),
        status: 'closed',
        notes: variance_notes || '',
        settings_snapshot: settings,
      });

      return Response.json({ ok: true, record });
    }

    // ── PDF (GET ?action=pdf&recordId=...) — regenerate from the frozen record ──
    if (action === 'pdf') {
      const recordId = body.recordId || url.searchParams.get('recordId');
      if (!recordId) return Response.json({ error: 'recordId required' }, { status: 400 });
      const records = await base44.entities.DayEndRecord.filter({ vendor_id: user.id, id: recordId });
      if (records.length === 0) return Response.json({ error: 'Record not found' }, { status: 404 });
      const record = records[0];
      const pdf = buildPdf(record, user);
      const bytes = pdf.output('arraybuffer');
      return new Response(bytes, {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="day_end_${record.business_date}.pdf"` },
      });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}

function buildPdf(record: any, user: any): jsPDF {
  const doc = new jsPDF();
  const currency = record.currency || 'USD';
  const tz = record.timezone || 'UTC';
  const s = record.summary || {};
  const cash = record.cash_reconciliation || {};
  const money = (n: number | null) => formatMoney(currency, n);
  const ACCENT: [number, number, number] = [37, 99, 235];

  // Header
  doc.setFontSize(18); doc.setTextColor(...ACCENT);
  doc.text(user.vendor_store_name || 'Day End Report', 20, 20);
  doc.setFontSize(11); doc.setTextColor(0, 0, 0);
  const dayLabel = new Intl.DateTimeFormat(undefined, { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(record.business_day_start));
  doc.text(`Day End Report — ${dayLabel}`, 20, 28);
  doc.setFontSize(9); doc.setTextColor(90, 90, 90);
  const win = `${new Intl.DateTimeFormat(undefined, { timeZone: tz, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(record.business_day_start))} → ${new Intl.DateTimeFormat(undefined, { timeZone: tz, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(record.business_day_end))}`;
  doc.text(`Business day: ${win}`, 20, 34);
  doc.text(`Closed by: ${record.closed_by_name || '—'}   Closed at: ${new Intl.DateTimeFormat(undefined, { timeZone: tz, dateStyle: 'short', timeStyle: 'short' }).format(new Date(record.closed_at))}`, 20, 40);

  let y = 50;
  const section = (title: string) => { if (y > 265) { doc.addPage(); y = 20; } doc.setFontSize(13); doc.setTextColor(0, 0, 0); doc.text(title, 20, y); y += 8; doc.setFontSize(10); };
  const line = (label: string, val: string) => { if (y > 280) { doc.addPage(); y = 20; } doc.setTextColor(60, 60, 60); doc.text(label, 26, y); doc.setTextColor(0, 0, 0); doc.text(val, 100, y); y += 6; };

  // Headline
  section('Summary');
  line('Total revenue', money(s.headline?.totalRevenue));
  line('Total orders', String(s.headline?.totalOrders ?? 0));
  line('Average order value', money(s.headline?.avgOrderValue));
  const cmp = s.headline?.comparison;
  if (cmp) {
    line('vs last week (revenue)', cmp.revenueGrowthPct === undefined ? '—' : `${cmp.revenueGrowthPct >= 0 ? '+' : ''}${cmp.revenueGrowthPct.toFixed(1)}%`);
    line('vs last week (orders)', cmp.ordersGrowthPct === undefined ? '—' : `${cmp.ordersGrowthPct >= 0 ? '+' : ''}${cmp.ordersGrowthPct.toFixed(1)}%`);
  }

  // Channels
  y += 4; section('Orders by channel');
  for (const c of s.channels || []) line(c.label, `${c.count} · ${money(c.revenue)}${c.available ? '' : ' (not tracked)'}`);
  line('Direct revenue', money(s.directVsAggregator?.directRevenue));
  line('Commission saved (direct)', money(s.directVsAggregator?.commissionSaved));

  // Fulfilment
  y += 4; section('Orders by fulfilment');
  line('Delivery', String(s.fulfilment?.delivery ?? 0));
  line('Pickup', String(s.fulfilment?.pickup ?? 0));
  line('Dine-in', String(s.fulfilment?.dine_in ?? 0));

  // Status
  y += 4; section('Orders by status');
  line('Completed', String(s.status?.completed ?? 0));
  line('Cancelled', String(s.status?.cancelled ?? 0));
  line('Refunded', String(s.status?.refunded ?? 0));
  if (s.status?.inProgress) line('In progress', String(s.status.inProgress));
  const cl = s.status?.cancelledList || [];
  if (cl.length) { y += 2; doc.setFontSize(9); doc.text('Cancelled orders:', 26, y); y += 5; for (const o of cl) { if (y > 280) { doc.addPage(); y = 20; } doc.text(`${o.order_number} — ${money(o.amount)} — ${o.reason}`, 30, y); y += 5; } doc.setFontSize(10); }
  const rl = s.status?.refundedList || [];
  if (rl.length) { y += 2; doc.setFontSize(9); doc.text('Refunded orders:', 26, y); y += 5; for (const o of rl) { if (y > 280) { doc.addPage(); y = 20; } doc.text(`${o.order_number} — ${money(o.amount)} — ${o.reason}`, 30, y); y += 5; } doc.setFontSize(10); }

  // Payments
  y += 4; section('Payments');
  for (const p of s.payments || []) line(p.label, `${p.count} · ${money(p.amount)}`);
  if (s.paymentDiscrepancy && Math.abs(s.paymentDiscrepancy) > 0.01) { doc.setTextColor(190, 40, 40); doc.text(`⚠ Payments do not sum to revenue (off by ${money(s.paymentDiscrepancy)})`, 26, y); y += 6; doc.setTextColor(0, 0, 0); }

  // Deductions
  y += 4; section('Deductions');
  line('Discounts', money(s.deductions?.discounts));
  line('Refunds issued', money(s.deductions?.refundsIssued));
  line('Price overrides (value adjusted)', money(s.deductions?.overridesValue));
  line('Delivery fees collected', money(s.deductions?.deliveryFees));
  line('Taxes collected', money(s.deductions?.taxes));
  line('Packaging fees', money(s.deductions?.packagingFees));
  line('Other fees', money(s.deductions?.otherFees));
  line('Tips', s.deductions?.tips === null ? 'not tracked' : money(s.deductions?.tips));
  if (s.deductions?.couponCodes?.length) { y += 2; doc.setFontSize(9); doc.text('Coupon codes used:', 26, y); y += 5; for (const c of s.deductions.couponCodes) { if (y > 280) { doc.addPage(); y = 20; } doc.text(`${c.code} — ${money(c.amount)}`, 30, y); y += 5; } doc.setFontSize(10); }

  // Cash reconciliation
  y += 4; section('Cash reconciliation');
  line('Expected cash', money(cash.expectedCash));
  line('Opening float', money(cash.opening_float));
  line('Counted cash', money(cash.counted_cash));
  line('Variance', `${money(cash.variance)} (${cash.over_short})`);
  line('Within tolerance', cash.withinTolerance ? 'Yes' : 'No');
  if (cash.riders?.length) { y += 2; doc.setFontSize(9); doc.text('Riders:', 26, y); y += 5; for (const r of cash.riders) { if (y > 280) { doc.addPage(); y = 20; } doc.text(`${r.name} — holds ${money(r.holds)} — ${r.returned ? 'returned' : 'NOT returned'}`, 30, y); y += 5; } doc.setFontSize(10); }
  if (cash.notes) { y += 2; doc.setFontSize(9); doc.text('Notes:', 26, y); y += 5; const wrapped = doc.splitTextToSize(cash.notes, 160); doc.text(wrapped, 30, y); y += wrapped.length * 5; }

  // Top items
  y += 4; section('Top items by quantity');
  for (let i = 0; i < (s.topItems || []).length; i++) { const it = s.topItems[i]; if (y > 280) { doc.addPage(); y = 20; } doc.text(`${i + 1}. ${it.name}`, 26, y); doc.text(`${it.qty}`, 130, y); doc.text(money(it.revenue), 160, y); y += 6; }

  // Unavailable items
  if (s.unavailableItems?.length) { y += 4; section('Items unavailable at close'); for (const it of s.unavailableItems) { if (y > 280) { doc.addPage(); y = 20; } doc.text(it.name, 26, y); y += 6; } }

  // Peak hours
  y += 4; section('Peak hours (orders per hour)');
  const busy = (s.peakHours || []).filter((h: any) => h.count > 0);
  for (const h of busy) { if (y > 280) { doc.addPage(); y = 20; } doc.text(`${String(h.hour).padStart(2, '0')}:00`, 26, y); doc.text(String(h.count), 60, y); y += 6; }

  // Staff
  if (s.staffRows?.length) { y += 4; section('Staff'); for (const r of s.staffRows) { if (y > 280) { doc.addPage(); y = 20; } doc.text(r.name, 26, y); doc.text(`${r.orders} orders`, 90, y); doc.text(money(r.revenue), 140, y); doc.text(r.hours === null ? '—' : `${r.hours}h`, 170, y); y += 6; } }

  doc.setFontSize(8); doc.setTextColor(150, 150, 150);
  doc.text('This record is frozen and immutable. Corrections require a separate adjustment entry. — Powered by OrderFlow', 20, 290);
  return doc;
}