// Single source of truth for period-over-period metric comparison. Every
// metric surface uses this — Dashboard, Analytics, Day End — so the figures
// can never drift apart.
//
// Default comparison is WEEKDAY-MATCHED: a Saturday is not comparable to a
// Friday. "Today" compares against the same weekday last week; partial periods
// compare like-for-like (at 3pm Tuesday, against last Tuesday up to 3pm). A
// secondary "previous period" mode (yesterday / last week / last month) is
// available for vendors who prefer it.
//
// Suppression rules (the point is to never show a misleading 0%):
//   - No prior-period activity at all  → omit the comparison entirely.
//   - Prior activity but value was 0   → absolute change, not a percentage.
//   - Fewer than 7 days of account age → suppress weekday-matched entirely.

import { businessDayWindow, parseInstant, parseRollover, wallParts, localWallToInstant } from "@/lib/businessDay";
import { computeRevenue } from "@/lib/revenue";

const DAY = 86400000;

export function weekdayName(date, tz) {
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone: tz || "UTC", weekday: "long" }).format(new Date(date));
  } catch {
    return new Date(date).toLocaleDateString(undefined, { weekday: "long" });
  }
}

export function accountAgeDays(createdDate, now = new Date()) {
  if (!createdDate) return Infinity;
  const t = new Date(createdDate).getTime();
  if (isNaN(t)) return Infinity;
  return (now.getTime() - t) / DAY;
}

// Current + prior windows for a preset. Weekday-matched by default; "previous"
// mode uses the immediately preceding full period.
export function comparisonWindows(preset, mode = "weekday", tz = "UTC", rollover, now = new Date(), customStart, customEnd) {
  const r = rollover || { hour: 4, minute: 0 };
  const bday = businessDayWindow(now, tz, r);

  if (preset === "daily" || preset === "today") {
    const curStart = bday.start;
    // Upper bound is the END of the business day, not `now`: a just-rung sale
    // carries a server UTC timestamp that can sit minutes AHEAD of the viewer's
    // browser clock, and curEnd = now would drop it from today's total. The
    // prior-window comparison below still uses elapsed-since-start for an
    // apples-to-apples "so far today vs same time last week".
    const curEnd = bday.end;
    const elapsed = now - curStart;
    if (mode === "previous") {
      const priorStart = new Date(curStart.getTime() - DAY);
      const priorEnd = new Date(priorStart.getTime() + DAY);
      return { curStart, curEnd, priorStart, priorEnd, label: "vs yesterday", priorLabel: "Yesterday" };
    }
    const priorStart = new Date(curStart.getTime() - 7 * DAY);
    const priorEnd = new Date(priorStart.getTime() + elapsed);
    const wd = weekdayName(priorStart, tz);
    return { curStart, curEnd, priorStart, priorEnd, label: `vs last ${wd}`, priorLabel: `Last ${wd}` };
  }

  if (preset === "weekly" || preset === "week") {
    const curStart = new Date(bday.start.getTime() - 7 * DAY);
    // End of today's business day, not `now` — see the daily branch: keeps a
    // just-rung sale (server clock ahead of the browser) inside the window.
    const curEnd = bday.end;
    const elapsed = now - curStart;
    const priorStart = new Date(curStart.getTime() - 7 * DAY);
    const priorEnd = mode === "previous"
      ? new Date(priorStart.getTime() + 7 * DAY)
      : new Date(priorStart.getTime() + elapsed);
    return { curStart, curEnd, priorStart, priorEnd, label: "vs last week", priorLabel: "Last week" };
  }

  if (preset === "monthly" || preset === "month") {
    const w = wallParts(tz, now.getTime());
    const curStart = new Date(localWallToInstant(tz, w.year, w.month, 1, r.hour, r.minute));
    // End of today's business day, not `now` — see the daily branch: keeps a
    // just-rung sale (server clock ahead of the browser) inside the window.
    const curEnd = bday.end;
    const elapsed = now - curStart;
    const prevMonthStart = new Date(localWallToInstant(tz, w.year, w.month - 1, 1, r.hour, r.minute));
    if (mode === "previous") {
      return { curStart, curEnd, priorStart: prevMonthStart, priorEnd: curStart, label: "vs last month", priorLabel: "Last month" };
    }
    const priorEnd = new Date(prevMonthStart.getTime() + elapsed);
    return { curStart, curEnd, priorStart: prevMonthStart, priorEnd, label: "vs last month", priorLabel: "Last month" };
  }

  // custom range → immediately preceding range of equal length
  const curStart = new Date(customStart);
  const curEnd = new Date(customEnd);
  const len = curEnd - curStart;
  const priorStart = new Date(curStart.getTime() - len);
  const priorEnd = new Date(curStart.getTime());
  return { curStart, curEnd, priorStart, priorEnd, label: "vs previous range", priorLabel: "Previous range" };
}

// One comparison result. priorHasData = whether the prior window had ANY order
// activity (the honest gate for "no prior data" vs "prior was zero").
export function buildComparison(current, prior, priorHasData, label, priorLabel) {
  if (!priorHasData) {
    return { current, prior: null, delta: null, pct: null, direction: "none", label, priorLabel, absolute: false, suppressed: true };
  }
  const delta = current - prior;
  if (prior === 0) {
    return { current, prior: 0, delta, pct: null, direction: current > 0 ? "up" : "flat", label, priorLabel, absolute: true, suppressed: false };
  }
  const pct = (delta / prior) * 100;
  const direction = Math.abs(pct) <= 2 ? "flat" : pct > 0 ? "up" : "down";
  return { current, prior, delta, pct, direction, label, priorLabel, absolute: false, suppressed: false };
}

// Compute the four dashboard metrics (orders, revenue, new customers, AOV)
// with their comparisons in one pass over a single fetched order list.
export function compareDashboardMetrics({ orders, customers, preset, mode = "weekday", tz = "UTC", rolloverTime = "04:00", createdDate, customStart, customEnd }) {
  const now = new Date();
  const rollover = parseRollover(rolloverTime);
  const suppressedByAge = accountAgeDays(createdDate, now) < 7;
  const w = comparisonWindows(preset, mode, tz, rollover, now, customStart, customEnd);

  const inPrior = orders.filter((o) => { const t = parseInstant(o.created_date).getTime(); return t >= w.priorStart.getTime() && t < w.priorEnd.getTime(); });
  const priorHasData = inPrior.length > 0;

  const inCur = orders.filter((o) => { const t = parseInstant(o.created_date).getTime(); return t >= w.curStart.getTime() && t < w.curEnd.getTime(); });
  const curRevenue = computeRevenue(inCur).net;
  const priorRevenue = computeRevenue(inPrior).net;
  const curOrders = inCur.length;
  const priorOrders = inPrior.length;

  const custs = customers || [];
  const curNewCust = custs.filter((c) => { const t = parseInstant(c.created_date).getTime(); return t >= w.curStart.getTime() && t < w.curEnd.getTime(); }).length;
  const priorNewCust = custs.filter((c) => { const t = parseInstant(c.created_date).getTime(); return t >= w.priorStart.getTime() && t < w.priorEnd.getTime(); }).length;

  const curAov = curOrders > 0 ? curRevenue / curOrders : 0;
  const priorAov = priorOrders > 0 ? priorRevenue / priorOrders : 0;

  const mk = (current, prior) => buildComparison(current, prior, priorHasData, w.label, w.priorLabel);
  const metrics = {
    orders: mk(curOrders, priorOrders),
    revenue: mk(curRevenue, priorRevenue),
    newCustomers: mk(curNewCust, priorNewCust),
    aov: mk(curAov, priorAov),
  };
  if (suppressedByAge) {
    Object.values(metrics).forEach((m) => { m.suppressed = true; });
  }
  return { suppressed: suppressedByAge, windows: w, metrics };
}