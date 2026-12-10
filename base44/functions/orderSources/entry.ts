/**
 * Order Sources — attribution + reporting backend.
 *
 * Actions:
 *   - attribute   : called by the Order-create automation. Derives `source`
 *                   from the legacy order_source enum when the creator didn't
 *                   set one (counter→pos, kiosk→kiosk, table→table_ordering).
 *                   Never overwrites an explicit source; leaves online→unknown.
 *   - backfill    : one-off bulk pass over a vendor's historical orders that
 *                   are missing a source, deriving the same way. Reports how
 *                   many remain unknown (online orders we can't split).
 *   - report      : compute the full direct-vs-aggregator report for a period
 *                   (used by CSV export so exported figures reconcile with the
 *                   on-screen report).
 *   - export      : return the report as CSV text.
 */

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  computeReport, deriveFromLegacy, resolveRates, reportToCsv,
} from "../../shared/orderSources.ts";

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    // Automation path: payload carries the created Order in `data`.
    if (body.event && body.data && !body.action) {
      return await attribute(base44, body.data);
    }

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const action = body.action;
    if (action === "backfill") return await backfill(base44, user);
    if (action === "report") return await report(base44, user, body);
    if (action === "export") return await exportCsv(base44, user, body);
    if (action === "attribute") return await attribute(base44, body.order || body.data);

    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

async function attribute(base44: any, order: any) {
  if (!order || !order.id) return Response.json({ ok: true, skipped: true });
  if (order.source && order.source !== "unknown") return Response.json({ ok: true, skipped: true });
  const derived = deriveFromLegacy(order.order_source);
  if (derived === "unknown") return Response.json({ ok: true, skipped: true, reason: "online" });
  try {
    await base44.asServiceRole.entities.Order.update(order.id, { source: derived });
    return Response.json({ ok: true, source: derived });
  } catch (e) {
    return Response.json({ ok: false, error: e.message });
  }
}

async function backfill(base44: any, user: any) {
  const orders = await base44.entities.Order.filter({ vendor_id: user.id }, "-created_date", 1000);
  const missing = orders.filter((o: any) => !o.source || o.source === "unknown");
  let updated = 0, stillUnknown = 0;
  for (const o of missing) {
    const derived = deriveFromLegacy(o.order_source);
    if (derived === "unknown") { stillUnknown++; continue; }
    try {
      await base44.entities.Order.update(o.id, { source: derived });
      updated++;
    } catch { /* keep going */ }
  }
  return Response.json({ ok: true, scanned: orders.length, missing: missing.length, updated, stillUnknown });
}

async function gatherOrders(base44: any, user: any) {
  // Page through up to ~2000 orders for the report window.
  const all: any[] = [];
  let skip = 0;
  while (skip < 2000) {
    const batch = await base44.entities.Order.filter({ vendor_id: user.id }, "-created_date", 500, skip);
    all.push(...batch);
    if (batch.length < 500) break;
    skip += 500;
  }
  return all;
}

function windowFromPayload(body: any, user: any) {
  const tz = user.vendor_timezone || "UTC";
  const rolloverTime = user.day_end_settings?.day_rollover_time || "04:00";
  const rates = resolveRates(user.aggregator_commission_rates);
  const currency = user.vendor_currency || "USD";
  const preset = body.preset || "week";
  const now = new Date();
  const rollover = { hour: 4, minute: 0 };
  const [h, m] = (rolloverTime || "04:00").split(":").map((x: string) => parseInt(x, 10));
  rollover.hour = isNaN(h) ? 4 : h; rollover.minute = isNaN(m) ? 0 : m;
  const dayMs = 86400000;
  const wallParts = (inst: number) => {
    const dtf = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
    const map: any = {};
    for (const p of dtf.formatToParts(new Date(inst))) map[p.type] = p.value;
    return map;
  };
  const localWallToInstant = (y: number, mo: number, d: number, hh: number, mi: number) => {
    const cand = Date.UTC(y, mo - 1, d, hh, mi);
    const off = (() => { const w = wallParts(cand); const asUTC = Date.UTC(+w.year, +w.month - 1, +w.day, +w.hour, +w.minute, +w.second || 0); return Math.round((asUTC - cand) / 60000); })();
    return cand - off * 60000;
  };
  const businessEnd = (() => {
    const w = wallParts(now.getTime());
    const rolloverToday = localWallToInstant(+w.year, +w.month, +w.day, rollover.hour, rollover.minute);
    const t = now.getTime();
    let start = t >= rolloverToday ? rolloverToday : localWallToInstant(+w.year, +w.month, +w.day - 1, rollover.hour, rollover.minute);
    return new Date(start + dayMs);
  })();

  let start: Date, end: Date;
  if (preset === "today") {
    end = businessEnd;
    start = new Date(end.getTime() - dayMs);
  } else if (preset === "week") {
    end = businessEnd;
    start = new Date(end.getTime() - 7 * dayMs);
  } else if (preset === "month") {
    end = businessEnd;
    start = new Date(end.getTime() - 30 * dayMs);
  } else if (body.start && body.end) {
    start = new Date(body.start);
    end = new Date(body.end);
  } else {
    end = businessEnd;
    start = new Date(end.getTime() - 7 * dayMs);
  }
  const len = end.getTime() - start.getTime();
  return {
    rates, currency,
    start, end,
    prevStart: new Date(start.getTime() - len),
    prevEnd: new Date(start.getTime()),
  };
}

async function report(base44: any, user: any, body: any) {
  const orders = await gatherOrders(base44, user);
  const w = windowFromPayload(body, user);
  const r = computeReport(orders, w);
  return Response.json({ ok: true, data: r });
}

async function exportCsv(base44: any, user: any, body: any) {
  const orders = await gatherOrders(base44, user);
  const w = windowFromPayload(body, user);
  const r = computeReport(orders, w);
  const csv = reportToCsv(r);
  return new Response(csv, {
    status: 200,
    headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="order_sources_${(body.preset || "export")}.csv"` },
  });
}