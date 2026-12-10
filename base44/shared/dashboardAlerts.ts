// Pure dashboard alert evaluation — the single server-side source of truth for
// which alert conditions fire on the vendor dashboard's first screen. Imported
// by the getDashboardSummary backend function and unit-tested directly, so the
// alert rules can never drift between the server and the (now thin) client.
//
// No SDK, no React, no Date.now() — `now` is passed via ctx so the rules are
// deterministic and testable. Mirrors the alert logic that previously lived in
// AlertsBlock.jsx's useMemo, minus the "paused" alert (which the client adds
// from its pause-control props, since the resume action cannot be serialized).

import { businessDayWindow, parseRollover, resolveSettings } from "./businessDay.ts";
import { evaluateAvailability, isOpenNow } from "./availability.ts";
import { normalizePackage } from "./planGating.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AlertRow {
  id: string;
  tone: "danger" | "warning" | "info";
  text: string;
  actionLabel: string;
  actionTarget: string; // page key resolved client-side via createPageUrl
}

export interface AlertCtx {
  now: number;
  user: any;
  orders: any[];
  menuItems: any[];
  inventory: any[];
  cash: { openSessions: any[]; riders: any[]; sessions: any[]; tills: any[] } | null;
  failedRefunds: any[];
  openIssues: any[];
  categories: any[];
  schedules: any[];
  vendorProfile: any;
  printers: any[];
  failedJobs: any[];
  posOverrides: any[];
  printSettings: any;
  reviews: any[];
  // Enabled payment gateways currently in a test / sandbox mode, resolved by
  // getDashboardSummary (server-side key/flag inspection only).
  testModeGateways?: string[];
  // Square connection truth for the dashboard alert, resolved by
  // getDashboardSummary from the vendor's ThirdPartyIntegration row. An
  // enabled-but-dead Square connection must surface on the dashboard, not be
  // discovered by a customer who cannot pay.
  square?: { enabled: boolean; state: SquareConnectionState } | null;
}

export type SquareConnectionState = "ok" | "disconnected" | "expired" | "no_location";

// Pure state derivation — no SDK. `now` comes from ctx so the rule is
// deterministic and testable. Mirrors the shape squareCheckoutAvailability
// enforces at checkout (squareCheckoutCore.ts) so the toggle guard, the
// dashboard alert and the checkout gate can never disagree.
export function squareConnectionState(integration: any, now: number): SquareConnectionState {
  if (!integration || integration.status !== "connected") return "disconnected";
  const c = integration.credentials || {};
  if (!c.access_token && !c.refresh_token) return "disconnected";
  if (!c.location_id) return "no_location";
  if (c.token_expires_at && new Date(c.token_expires_at).getTime() < now && !c.refresh_token) return "expired";
  return "ok";
}

// ── Trial / plan helpers (mirror src/lib/trialStatus.js, parameterised by `now`) ──
export function trialEndDate(user: any, now: number): number | null {
  if (!user) return null;
  if (user.trial_end_date) return new Date(user.trial_end_date).getTime();
  if (!user.is_trial_active) return null;
  const start = user.trial_start_date ? new Date(user.trial_start_date).getTime() : now;
  return start + 30 * DAY_MS;
}

export function trialDaysLeft(user: any, now: number): number {
  const end = trialEndDate(user, now);
  if (!end) return 0;
  const rem = end - now;
  if (rem <= 0) return 0;
  return Math.max(1, Math.ceil(rem / DAY_MS));
}

export function hasActiveSubscription(user: any, now: number): boolean {
  if (!user) return false;
  if (user.stripe_subscription_id) return true;
  if (user.subscription_expires && new Date(user.subscription_expires).getTime() > now) return true;
  return false;
}

// 'normal' | 'urgent' | 'critical' | 'blocked'
export function trialStage(user: any, now: number): string {
  if (!user) return "normal";
  const end = trialEndDate(user, now);
  if (!end) return "normal";
  const trialEnded = now >= end;
  const pkg = normalizePackage(user.subscription_package);
  const requiresPayment = pkg === "standard" || pkg === "all_in_one";
  if (trialEnded && !hasActiveSubscription(user, now) && requiresPayment) return "blocked";
  if (!user.is_trial_active) return "normal";
  const days = trialDaysLeft(user, now);
  if (days <= 0) return "blocked";
  if (days >= 8) return "normal";
  if (days >= 3) return "urgent";
  return "critical";
}

export function hasPaymentMethod(user: any): boolean {
  const pm = user?.vendor_payment_methods;
  if (!pm || typeof pm !== "object") return false;
  return Object.values(pm).some((v: any) => v && typeof v === "object" && v.enabled === true);
}

function timeAgo(d: string | number, now: number): string {
  const m = Math.floor((now - new Date(d).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function evaluateDashboardAlerts(ctx: AlertCtx): AlertRow[] {
  const list: AlertRow[] = [];
  const { now, user, orders, menuItems, inventory, cash, failedRefunds, openIssues, categories, schedules, vendorProfile, printers, failedJobs, posOverrides, printSettings, reviews, testModeGateways } = ctx;

  // Orders older than 20 minutes not yet ready — genuine danger.
  const overdue = orders.filter((o) =>
    ["pending", "confirmed", "preparing"].includes(o.status) &&
    (now - new Date(o.created_date).getTime()) > 20 * 60 * 1000
  );
  if (overdue.length > 0) {
    list.push({
      id: "overdue", tone: "danger",
      text: `${overdue.length} ${overdue.length === 1 ? "order" : "orders"} overdue (>20 min)`,
      actionLabel: "View orders", actionTarget: "OrderManagement",
    });
  }

  // Items marked out of stock / 86'd.
  const outOfStock = menuItems.filter((m) => m.is_available === false);
  if (outOfStock.length > 0) {
    list.push({
      id: "oos", tone: "warning",
      text: `${outOfStock.length} ${outOfStock.length === 1 ? "item" : "items"} marked unavailable`,
      actionLabel: "Manage menu", actionTarget: "MenuManagement",
    });
  }

  // Low inventory warnings.
  const lowStock = inventory.filter((i) => i.is_active !== false && i.minimum_stock > 0 && i.current_stock <= i.minimum_stock);
  if (lowStock.length > 0) {
    list.push({
      id: "lowstock", tone: "warning",
      text: `${lowStock.length} inventory ${lowStock.length === 1 ? "item" : "items"} low on stock`,
      actionLabel: "View inventory", actionTarget: "InventoryManagement",
    });
  }

  // Payment method missing with trial ending / ended — danger.
  const stage = trialStage(user, now);
  const daysLeft = trialDaysLeft(user, now);
  const pkg = normalizePackage(user.subscription_package);
  const requiresPayment = pkg === "standard" || pkg === "all_in_one";
  const hasPayment = hasPaymentMethod(user);
  if (requiresPayment && !hasPayment && (stage === "critical" || stage === "blocked")) {
    list.push({
      id: "payment", tone: "danger",
      text: stage === "blocked"
        ? "Trial ended — add a payment method to activate your subscription"
        : `Trial ending in ${daysLeft} ${daysLeft === 1 ? "day" : "days"} — add a payment method`,
      actionLabel: "Add payment", actionTarget: "VendorPayment",
    });
  }

  // ── Cash Management alerts ──
  if (cash) {
    const settings = resolveSettings(user?.day_end_settings);
    const rollover = parseRollover(settings.day_rollover_time);
    const nowBd = businessDayWindow(new Date(now), user?.vendor_timezone || "UTC", rollover).start.getTime();

    const staleSession = (cash.openSessions || []).find((s) => new Date(s.business_day_start).getTime() < nowBd);
    if (staleSession) {
      list.push({
        id: "stale_session", tone: "warning",
        text: `${staleSession.till_name} session still open from a previous day`,
        actionLabel: "Close it", actionTarget: "CashManagement",
      });
    }

    const overnightRiders = (cash.riders || []).filter((r) => r.heldFromPreviousDays);
    if (overnightRiders.length > 0) {
      list.push({
        id: "rider_overnight", tone: "warning",
        text: `${overnightRiders.length} rider${overnightRiders.length === 1 ? "" : "s"} holding cash overnight`,
        actionLabel: "Settle", actionTarget: "CashManagement",
      });
    }

    const closed = (cash.sessions || []).filter((s) => s.status === "closed").sort((a, b) => new Date(b.closed_at).getTime() - new Date(a.closed_at).getTime());
    if (closed.length > 0) {
      const last = closed[0];
      const v = Math.abs(Number(last.variance) || 0);
      const tol = Math.min(Math.abs(Number(last.expected_balance) || 0) * (settings.cash_tolerance_pct / 100), settings.cash_tolerance_flat);
      if (v > tol && v > 0.01) {
        list.push({
          id: "variance", tone: "danger",
          text: `Cash variance on last close (${last.till_name}): ${Number(last.variance) < 0 ? "short" : "over"}`,
          actionLabel: "Review", actionTarget: "CashManagement",
        });
      }
    }

    const overTills = (cash.openSessions || []).filter((s) => {
      const till = (cash.tills || []).find((t) => t.id === s.till_id);
      return till && Number(till.drop_threshold) > 0 && Number(s.expected) > Number(till.drop_threshold);
    });
    if (overTills.length > 0) {
      const t = overTills[0];
      list.push({
        id: "drop_threshold", tone: "warning",
        text: `${t.till_name} holds above the drop threshold — consider a drop`,
        actionLabel: "Record drop", actionTarget: "CashManagement",
      });
    }
  }

  // Square enabled but the connection dead (disconnected / expired / no
  // location): checkout would offer a card option that cannot complete. Read
  // from the live connection state, never from the toggle.
  if (ctx.square?.enabled && ctx.square.state && ctx.square.state !== "ok") {
    list.push({
      id: "square_connection", tone: "danger",
      text: ctx.square.state === "expired"
        ? "Your Square connection has expired — customers cannot pay by card. Reconnect on the Square page."
        : ctx.square.state === "no_location"
          ? "Square is enabled but no Square location is selected — card payments will fail."
          : "Square is enabled but not connected — reconnect on the Square page or turn Square off.",
      actionLabel: "Reconnect", actionTarget: "SquarePOSIntegration",
    });
  }

  // A gateway in sandbox / test mode passes every enabled-and-credentials
  // check while being unusable for real customers. One persistent danger row
  // per affected gateway until the mode is live or the method is off.
  for (const name of testModeGateways || []) {
    list.push({
      id: `test_mode_${name.toLowerCase().replace(/\s+/g, "_")}`,
      tone: "danger",
      text: `${name} is in test mode — customers cannot pay`,
      actionLabel: "Fix in settings", actionTarget: "StoreSettings",
    });
  }

  // Failed refunds — danger.
  if (failedRefunds.length > 0) {
    list.push({
      id: "failed_refund", tone: "danger",
      text: `${failedRefunds.length} refund ${failedRefunds.length === 1 ? "call failed" : "calls failed"} — retry or refund manually`,
      actionLabel: "Review", actionTarget: "OrderManagement",
    });
  }

  // Unresolved order issues — warning.
  if (openIssues.length > 0) {
    list.push({
      id: "open_issues", tone: "warning",
      text: `${openIssues.length} unresolved order ${openIssues.length === 1 ? "issue" : "issues"}`,
      actionLabel: "View", actionTarget: "OrderManagement",
    });
  }

  // Items 86'd for more than 24 hours.
  const dayAgo = now - 24 * 3600 * 1000;
  const longOos = menuItems.filter((m) => m.is_available === false && new Date(m.updated_date).getTime() < dayAgo);
  if (longOos.length > 0) {
    list.push({
      id: "oos_stale", tone: "warning",
      text: `${longOos.length} item${longOos.length === 1 ? "" : "s"} 86'd for over 24h — restock or schedule`,
      actionLabel: "Review", actionTarget: "MenuManagement",
    });
  }

  // No orderable items during opening hours.
  if (vendorProfile && menuItems.length > 0) {
    const tz = vendorProfile.vendor_timezone || "UTC";
    const hours = vendorProfile.vendor_operating_hours;
    const pausedMs = vendorProfile.orders_paused_until ? new Date(vendorProfile.orders_paused_until).getTime() : null;
    const open = isOpenNow(hours, tz, now);
    const paused = !!(pausedMs && pausedMs > now);
    if (open.open && !paused) {
      const schedById = new Map(schedules.map((s) => [s.id, s]));
      const catById = new Map(categories.map((c) => [c.id, c]));
      const orderableCount = menuItems.filter((item) => {
        const category = catById.get(item.category_id) || null;
        const sItem = item.schedule_id ? schedById.get(item.schedule_id) : null;
        const sCat = category?.schedule_id ? schedById.get(category.schedule_id) : null;
        return evaluateAvailability({ item, category, scheduleItem: sItem, scheduleCat: sCat, tz, operatingHours: hours, pausedUntilMs: pausedMs, nowMs: now }).available;
      }).length;
      if (orderableCount === 0) {
        list.push({
          id: "menu_empty", tone: "danger",
          text: "No items orderable during opening hours — check schedules & 86'd items",
          actionLabel: "Manage menu", actionTarget: "MenuManagement",
        });
      }
    }
  }

  // Kitchen / receipt printer offline.
  const offlinePrinters = printers.filter((p) => p.connection === "network" && (p.status === "offline" || p.status === "error"));
  if (offlinePrinters.length > 0) {
    list.push({
      id: "printer_offline", tone: "danger",
      text: `${offlinePrinters[0].name} printer offline — ${offlinePrinters.length === 1 ? "tickets will not print" : `${offlinePrinters.length} printers down`}`,
      actionLabel: "Printers", actionTarget: "Printers",
    });
  }

  const drawerOffline = offlinePrinters.filter((p) => p.cash_drawer);
  if (drawerOffline.length > 0) {
    list.push({
      id: "drawer_offline", tone: "danger",
      text: `Counter printer offline — cash drawer cannot open (${drawerOffline[0].name}). Cash sales still record; alert the staff.`,
      actionLabel: "Printers", actionTarget: "Printers",
    });
  }

  // Failed print jobs — danger.
  if (failedJobs.length > 0) {
    const j = failedJobs[0];
    list.push({
      id: "print_failed", tone: "danger",
      text: `${failedJobs.length} print ${failedJobs.length === 1 ? "job failed" : "jobs failed"} — e.g. ${j.receipt_type} for #${j.order_number}`,
      actionLabel: "Retry / review", actionTarget: "Printers",
    });
  }

  // POS price-override threshold.
  const overrideThreshold = Number(printSettings?.pos_override_alert_threshold) || 0;
  if (overrideThreshold > 0 && posOverrides.length > 0) {
    const bdStart = businessDayWindow(new Date(now), user?.vendor_timezone || "UTC", parseRollover(resolveSettings(user?.day_end_settings).day_rollover_time)).start.getTime();
    const todayValue = posOverrides
      .filter((o) => new Date(o.created_date).getTime() >= bdStart)
      .reduce((s, o) => s + Math.abs(Number(o.override_value) || 0), 0);
    if (todayValue > overrideThreshold) {
      list.push({
        id: "pos_overrides", tone: "warning",
        text: `POS price overrides today (${(user?.vendor_currency || "USD")} ${todayValue.toFixed(2)}) above the alert threshold`,
        actionLabel: "Review", actionTarget: "POSOverrideReport",
      });
    }
  }

  // Reviews: unreplied low / mid ratings within the last 7 days.
  const sevenAgo = now - 7 * DAY_MS;
  const unrepliedRecent = reviews.filter((r) => !r.reply?.text && new Date(r.created_date).getTime() > sevenAgo);
  const dangerRev = unrepliedRecent.filter((r) => r.rating <= 2).sort((a, b) => new Date(b.created_date).getTime() - new Date(a.created_date).getTime());
  const warnRev = unrepliedRecent.filter((r) => r.rating === 3).sort((a, b) => new Date(b.created_date).getTime() - new Date(a.created_date).getTime());
  if (dangerRev.length) {
    list.push({
      id: "review_low", tone: "danger",
      text: `${dangerRev[0].rating}-star review from ${dangerRev[0].customer_name || "a customer"} · ${timeAgo(dangerRev[0].created_date, now)}`,
      actionLabel: "Reply", actionTarget: "Reviews",
    });
  }
  if (warnRev.length) {
    list.push({
      id: "review_mid", tone: "warning",
      text: `3-star review from ${warnRev[0].customer_name || "a customer"} · ${timeAgo(warnRev[0].created_date, now)}`,
      actionLabel: "Reply", actionTarget: "Reviews",
    });
  }

  return list;
}