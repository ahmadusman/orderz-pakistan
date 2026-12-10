// Single consolidated read for the vendor dashboard's first screen.
//
// Replaces ~23 independent client polls (AlertsBlock's 13, TodayMetrics' orders,
// CashOnHandMetric, PrinterStatusIndicator, the shared vendor-profile fetches)
// with ONE backend call. Alert conditions are evaluated server-side and
// returned as resolved rows; the client never reasons over raw inventory /
// reviews / printers / etc. The fetched order set is returned raw only because
// the Today/Week/Month + weekday/previous metric toggle genuinely needs it
// client-side (one shared cache entry, not four fetchAllVendorOrders calls).
//
// Server-side cache: 25s per vendor, so multiple open tabs and rapid nav share
// one computation. Scoped with an explicit vendor_id (useEffectiveVendor
// semantics on the client); a non-admin may only request their own vendorId.

import { createClientFromRequest } from "npm:@base44/sdk@0.8.4";
import { cashOnHand, sessionExpected, riderFloat, businessDayStartFor, hasOvernightCash } from "../../shared/cashCompute.ts";
import { evaluateSetup } from "../../shared/trialHealth.ts";
import { normalizePackage, resolvePlatformSettings } from "../../shared/planGating.ts";
import {
  evaluateDashboardAlerts, trialStage, trialDaysLeft, hasPaymentMethod,
} from "../../shared/dashboardAlerts.ts";
import { resolveTestModeGateways } from "../../shared/testModeGateways.ts";
import { squareConnectionState } from "../../shared/dashboardAlerts.ts";

const CACHE_TTL = 25_000;
const cache = new Map<string, { ts: number; payload: any }>();

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    let body: any = {};
    try { body = await req.json(); } catch { body = {}; }
    const vendorId: string = body.vendorId || user.id;
    if (vendorId !== user.id && user.role !== "admin")
      return Response.json({ error: "Forbidden" }, { status: 403 });

    // Serve a fresh-enough cached payload so concurrent tabs / rapid nav share
    // one computation. Avoids stampedes when several components mount at once.
    const hit = cache.get(vendorId);
    const now = Date.now();
    if (hit && now - hit.ts < CACHE_TTL) {
      return Response.json({ ...hit.payload, _cached: true });
    }

    const tz = user.vendor_timezone || "UTC";
    const currency = user.vendor_currency || "USD";
    const v = base44.asServiceRole.entities;

    // All independent reads in one round trip. asServiceRole + explicit
    // vendor_id ⇒ never relies on RLS alone (admin sessions would otherwise
    // leak every vendor's records).
    const [
      menuItems, inventory, categories, schedules, reviews, failedRefunds,
      openIssues, printers, failedJobs, posOverrides, printSettingsList,
      vendorProfiles, tills, sessions, movements, riders, customers, platformSettingsList, vendorCredentials, squareIntegrations,
    ] = await Promise.all([
      v.MenuItem.filter({ vendor_id: vendorId }),
      v.InventoryItem.filter({ vendor_id: vendorId }),
      v.Category.filter({ vendor_id: vendorId }),
      v.AvailabilitySchedule.filter({ vendor_id: vendorId }),
      v.Review.filter({ vendor_id: vendorId }, "-created_date", 200),
      v.Refund.filter({ vendor_id: vendorId, status: "failed" }, "-issued_at", 20),
      v.OrderIssue.filter({ vendor_id: vendorId, is_resolved: false }, "-created_at", 20),
      v.Printer.filter({ vendor_id: vendorId, is_active: true }),
      v.PrintJob.filter({ vendor_id: vendorId, status: "failed" }, "-created_date", 20),
      v.POSPriceOverride.filter({ vendor_id: vendorId }, "-created_date", 500),
      v.PrintSettings.filter({ vendor_id: vendorId }),
      v.PublicVendorProfile.filter({ vendor_id: vendorId }),
      v.Till.filter({ vendor_id: vendorId }),
      v.CashSession.filter({ vendor_id: vendorId }, "-opened_at", 100),
      v.CashMovement.filter({ vendor_id: vendorId }, "-created_date", 500),
      v.DeliveryRider.filter({ vendor_id: vendorId }),
      v.Customer.filter({ vendor_id: vendorId }),
      v.PlatformSettings.filter({ setting_key: "main" }),
      v.VendorPaymentCredentials.filter({ vendor_id: vendorId }),
      v.ThirdPartyIntegration.filter({ vendor_id: vendorId, integration_type: "square_pos" }),
    ]);

    // Orders: paged (Order filter caps at 500). Needed for metrics, cash and
    // the overdue alert. Mirrors fetchAllVendorOrders — one shared fetch.
    const PAGE = 500;
    const MAXP = 10;
    const orders: any[] = [];
    let truncated = false;
    for (let p = 0; p < MAXP; p++) {
      const batch = await v.Order.filter({ vendor_id: vendorId }, "-created_date", PAGE, p * PAGE);
      orders.push(...batch);
      if (!batch || batch.length < PAGE) { truncated = false; break; }
      if (p === MAXP - 1 && batch.length === PAGE) truncated = true;
    }

    const vendorProfile = vendorProfiles[0] || null;
    const printSettings = printSettingsList[0] || null;
    // Effective settings (all 'main' records merged, newest wins) — the same
    // object the POS gate and the admin Feature Control panel read, so the
    // dashboard never shows a feature as enabled while the till is refused.
    const platformSettings = resolvePlatformSettings(platformSettingsList);
    // The dashboard's inventory nav badge only needs the low-stock count, not
    // the whole inventory table (resolved server-side, per the summary contract).
    const lowStockCount = inventory.filter((i: any) => i.is_active !== false && i.minimum_stock > 0 && i.current_stock <= i.minimum_stock).length;

    // Cash overview — same structures cashManagement's overview returns, so the
    // alert rules see identical fields (expected balances, overnight flags).
    const openSessions = sessions.filter((s: any) => s.status === "open").map((s: any) => ({
      ...s, expected: sessionExpected(s, movements, orders, sessions).expected,
    }));
    const riderRows = riders.map((r: any) => ({
      ...r, ...riderFloat(r.id, orders, movements),
      heldFromPreviousDays: hasOvernightCash(r.id, orders, movements, tz, user.day_end_settings),
    }));
    const onHand = cashOnHand(sessions, movements, orders);
    const cashOverview = { tills, sessions, openSessions, riders: riderRows };

    // Test / sandbox gateways: enabled methods whose credentials point at a
    // test environment (Square sandbox). Resolved server-side — the raw keys
    // never reach the browser.
    const testModeGateways = resolveTestModeGateways({
      paymentMethods: (vendorProfile as any)?.vendor_payment_methods,
      credentials: vendorCredentials[0] || null,
      squareIntegration: squareIntegrations[0] || null,
    });

    // Square connection truth for the dashboard alert: enabled comes from the
    // public profile; the live connection state comes from the vendor's
    // ThirdPartyIntegration row (server-side only — tokens never leave here).
    const sqpm = (vendorProfile as any)?.vendor_payment_methods?.square;
    const square = sqpm?.enabled
      ? { enabled: true, state: squareConnectionState(squareIntegrations[0] || null, now) }
      : null;

    const alerts = evaluateDashboardAlerts({
      now, user, orders, menuItems, inventory, cash: cashOverview,
      failedRefunds, openIssues, categories, schedules, vendorProfile,
      printers, failedJobs, posOverrides, printSettings, reviews,
      testModeGateways, square,
    });

    // Pause state.
    const pauseEndMs = vendorProfile?.orders_paused_until ? new Date(vendorProfile.orders_paused_until).getTime() : 0;
    const paused = pauseEndMs > now;

    // Setup checklist (server-evaluated; the "share" step is client-localStorage
    // only, so linkShared=false server-side — the client can merge that one in
    // if needed; it does not affect first-screen alert rendering).
    const orderTypes = vendorProfile?.vendor_order_types || [];
    const isPickupOnly = orderTypes.length === 1 && orderTypes[0] === "pickup";
    const setup = evaluateSetup({ menuItemCount: menuItems.length, vendorProfile, linkShared: false, isPickupOnly });

    // Plan / trial indicators.
    const pkg = normalizePackage(user.subscription_package);
    const stage = trialStage(user, now);
    const daysLeft = trialDaysLeft(user, now);
    const requiresPayment = pkg === "standard" || pkg === "all_in_one";
    const hasPay = hasPaymentMethod(user);

    // Printer status summary.
    const networkPrinters = printers.filter((p: any) => p.connection === "network");
    const offlinePrinters = networkPrinters.filter((p: any) => p.status === "offline" || p.status === "error");
    const allConnected = networkPrinters.length > 0 && networkPrinters.every((p: any) => p.status === "connected");

    const payload = {
      ts: now,
      vendorId, currency, timezone: tz, truncated,
      // Raw order set + customers: the one shared cache entry for the metric
      // surfaces (TodayMetrics / OrderSources / CommissionSavingsCard) that
      // genuinely need raw orders. Alert sources are NOT returned raw.
      orders, customers,
      // Read-only shared reads consumed directly by the dashboard first screen
      // (categories / menu items / inventory / platform settings). Returned raw
      // because the dashboard's menu + nav-badge + gating UI genuinely needs
      // them — they are NOT alert reasoning (those are resolved into `alerts`).
      menuItems, categories, platformSettings, reviews, lowStockCount,
      alerts,
      test_mode_gateways: testModeGateways,
      cashOnHand: onHand,
      openSessionCount: openSessions.length,
      printers: {
        total: printers.length,
        networkCount: networkPrinters.length,
        offlineCount: offlinePrinters.length,
        allConnected,
        drawerOffline: offlinePrinters.some((p: any) => p.cash_drawer),
        offlineNames: offlinePrinters.map((p: any) => p.name),
      },
      failedPrintJobs: failedJobs.length,
      pause: { paused, pauseEndMs },
      setup,
      plan: { package: pkg, trialStage: stage, trialDaysLeft: daysLeft, requiresPayment, hasPayment: hasPay },
    };

    cache.set(vendorId, { ts: now, payload });
    if (cache.size > 500) { const k = cache.keys().next().value; if (k) cache.delete(k); }
    return Response.json(payload);
  } catch (e: any) {
    return Response.json({ error: e?.message || "Failed to load dashboard summary" }, { status: 500 });
  }
}