import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { buildTestPage } from "../../shared/receiptLayout.ts";
import { toBase64, drawerKickBytes } from "../../shared/escpos.ts";
import { enqueueReceipts, drawerPinNum, logDrawerMovement, DRAWER_TTL_MS } from "../../shared/receiptQueue.ts";

// Phase 1 thermal-print orchestrator.
//
// Reachability note (see architecture spec): the edge runtime cannot open raw
// TCP sockets to a vendor LAN printer, and vendor LANs are behind NAT. So
// network auto-printing from the server is NOT available — it requires a local
// bridge (Phase 2). This function still records PrintJobs (the queue) so a
// bridge can pull them, builds the ESC/POS payload for the bridge, and serves
// browser-fallback jobs that the vendor's open OrderFlow tab prints. It never
// reports a network print as successful without a confirmed socket write.

async function tcpProbe(ip: string, port: number, ms = 4000): Promise<{ reachable: boolean; error?: string }> {
  // The edge runtime does not expose Deno.connect to arbitrary hosts. Even if it
  // did, vendor printers sit behind NAT. Probe defensively and report the real
  // reason so the UI never claims reachability it doesn't have.
  // @ts-ignore
  const deno: any = (globalThis as any).Deno;
  if (!deno || typeof deno.connect !== "function") {
    return { reachable: false, error: "Server runtime cannot open raw TCP sockets — network printing requires the local bridge (Phase 2)." };
  }
  try {
    const conn = await Promise.race([
      deno.connect({ hostname: ip, port }),
      new Promise((_, rej) => setTimeout(() => rej(new Error("Connection timed out")), ms)),
    ]);
    try { (conn as any).close(); } catch {}
    return { reachable: true };
  } catch (e: any) {
    return { reachable: false, error: (e && e.message) || "unreachable" };
  }
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const action = body.action;

    // ── Test connection to a network printer ──
    if (action === "testConnection") {
      const { ip, port } = body;
      if (!ip) return Response.json({ error: "IP required" }, { status: 400 });
      const res = await tcpProbe(String(ip), Number(port || 9100));
      return Response.json(res);
    }

    // ── Heartbeat: probe one printer and record its status ──
    if (action === "heartbeat") {
      const { printer_id } = body;
      const printer = await base44.entities.Printer.get(printer_id);
      if (!printer || printer.vendor_id !== user.id) return Response.json({ error: "Not found" }, { status: 404 });
      if (printer.connection !== "network") {
        await base44.entities.Printer.update(printer.id, { status: "unknown", last_error: "Browser printers do not report network status" });
        return Response.json({ reachable: false, note: "browser" });
      }
      const res = await tcpProbe(printer.ip, printer.port || 9100);
      await base44.entities.Printer.update(printer.id, {
        status: res.reachable ? "connected" : "offline",
        last_seen: res.reachable ? new Date().toISOString() : printer.last_seen,
        last_error: res.reachable ? "" : res.error,
      });
      return Response.json(res);
    }

    // ── Enqueue print jobs for an order ──
    // Core lives in shared/receiptQueue.ts (also used by managePOSTerminal's
    // token-authed queue_receipt action, so the POS till and this vendor-
    // session path queue receipts with identical rules).
    if (action === "enqueue") {
      const { order_id, event, receipt_types: explicit, triggered_by = "auto", is_reprint = false, is_changed = false, payment_method, has_cash } = body;
      if (!order_id) return Response.json({ error: "order_id required" }, { status: 400 });
      const order = await base44.asServiceRole.entities.Order.get(order_id);
      if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
      if (order.vendor_id !== user.id && user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });

      let vendorForTax: any = user;
      if (order.vendor_id !== user.id) {
        try { vendorForTax = await base44.asServiceRole.entities.User.get(order.vendor_id); } catch { vendorForTax = {}; }
      }

      const result = await enqueueReceipts(base44, {
        vendorId: order.vendor_id,
        order,
        event: event || "manual",
        receiptTypes: explicit,
        triggeredBy: triggered_by,
        isReprint: is_reprint,
        isChanged: is_changed,
        paymentMethod: payment_method,
        hasCash: has_cash,
        taxId: (vendorForTax && vendorForTax.tax_id) || "",
        taxIdLabel: (vendorForTax && vendorForTax.tax_id_label) || "",
        actor: user,
      });

      if (!result.created.length && !result.types.length) return Response.json({ jobs: [], note: "No receipt types enabled for this event" });
      return Response.json({ jobs: result.created.length, created: result.created, drawer: result.drawer });
    }

    // ── Kick a cash drawer with no print job (test / no-sale / day-end) ──
    if (action === "kickDrawer") {
      const { printer_id, trigger = "manual", reason } = body;
      if (!printer_id) return Response.json({ error: "printer_id required" }, { status: 400 });
      const printer = await base44.entities.Printer.get(printer_id);
      if (!printer || (printer.vendor_id !== user.id && user.role !== "admin")) return Response.json({ error: "Not found" }, { status: 404 });
      if (!["network", "bluetooth", "usb"].includes(printer.connection)) return Response.json({ error: "Browser (OS-dialog) printers cannot drive a cash drawer. Connect a network or paired Bluetooth/USB printer with a drawer." }, { status: 400 });
      if (!printer.cash_drawer) return Response.json({ error: "This printer has no cash drawer configured." }, { status: 400 });

      // Permission: no-sale is a permissioned action.
      if (trigger === "nosale") {
        const roles = (await base44.entities.PrintSettings.filter({ vendor_id: printer.vendor_id }))[0] || {};
        const allowed = roles.nosale_allowed_roles && roles.nosale_allowed_roles.length ? roles.nosale_allowed_roles : ["admin"];
        if (!allowed.includes(user.role) && user.role !== "admin") return Response.json({ error: "Not permitted to open the drawer (No Sale). Ask an owner/manager." }, { status: 403 });
      }

      const pin = drawerPinNum(printer.drawer_pin);
      const bytes = toBase64(drawerKickBytes(pin, printer.drawer_pulse_on, printer.drawer_pulse_off));
      const job = await base44.entities.PrintJob.create({
        vendor_id: printer.vendor_id,
        printer_id: printer.id,
        printer_name: printer.name,
        printer_connection: printer.connection,
        receipt_type: "drawer",
        drawer_trigger: trigger,
        status: "pending",
        attempts: 0,
        next_attempt_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + DRAWER_TTL_MS).toISOString(),
        bytes_base64: bytes,
        triggered_by: "manual",
      });

      // No-sale is always recorded as a cash movement (loss-prevention signal).
      // test kicks are not recorded (they are diagnostics).
      if (trigger === "nosale") {
        await logDrawerMovement(base44, printer.vendor_id, "drawer_nosale", trigger, user, printer.id, undefined, reason);
      }

      // Fire-and-forget: never claim the drawer opened without hardware
      // confirmation. If the printer is offline, flag the job so the alert fires.
      if (printer.status === "offline" || printer.status === "error") {
        await base44.entities.PrintJob.update(job.id, { status: "failed", last_error: "Printer offline — cash drawer cannot open." });
        return Response.json({ sent: false, error: "Printer offline — cash drawer cannot open.", job_id: job.id });
      }
      return Response.json({ sent: true, note: "Command sent (drawer status not confirmed by hardware)", job_id: job.id });
    }

    // ── Auto-select a cash-drawer printer and kick for a trigger that is not
    // tied to a specific printer (cash refund, day-end, no-sale). Respects the
    // same permission, expiry and audit rules as kickDrawer.
    if (action === "kickAuto") {
      const { trigger = "manual", reason, order_id } = body;
      const settingsList = await base44.entities.PrintSettings.filter({ vendor_id: user.id });
      const settings = (settingsList && settingsList[0]) || {};
      const printers = (await base44.entities.Printer.filter({ vendor_id: user.id, is_active: true })) || [];
      const drawerPrinters = printers.filter((p: any) => p.cash_drawer && ["network", "bluetooth", "usb"].includes(p.connection) && Array.isArray(p.roles) && p.roles.includes("receipt"));

      if (trigger === "nosale") {
        const allowed = settings.nosale_allowed_roles && settings.nosale_allowed_roles.length ? settings.nosale_allowed_roles : ["admin"];
        if (!allowed.includes(user.role) && user.role !== "admin") return Response.json({ error: "Not permitted to open the drawer (No Sale). Ask an owner/manager." }, { status: 403 });
      }
      if (trigger === "cash_refund" && settings.drawer_on_cash_refund === false) return Response.json({ sent: false, note: "Cash-refund drawer kick disabled in settings." });
      if (trigger === "day_end" && settings.drawer_on_day_end !== true) return Response.json({ sent: false, note: "Day-end drawer kick disabled in settings." });
      if (!drawerPrinters.length) return Response.json({ sent: false, error: "No network printer with a cash drawer configured." });

      const results: any[] = [];
      for (const p of drawerPrinters) {
        const bytes = toBase64(drawerKickBytes(drawerPinNum(p.drawer_pin), p.drawer_pulse_on, p.drawer_pulse_off));
        const offline = p.status === "offline" || p.status === "error";
        const job = await base44.entities.PrintJob.create({
          vendor_id: user.id,
          order_id: order_id || null,
          printer_id: p.id,
          printer_name: p.name,
          printer_connection: p.connection,
          receipt_type: "drawer",
          drawer_trigger: trigger,
          status: offline ? "failed" : "pending",
          attempts: 0,
          next_attempt_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + DRAWER_TTL_MS).toISOString(),
          bytes_base64: bytes,
          last_error: offline ? "Printer offline — cash drawer cannot open." : "",
          triggered_by: "manual",
        });
        if (!offline && trigger === "nosale") await logDrawerMovement(base44, user.id, "drawer_nosale", trigger, user, p.id, undefined, reason);
        if (!offline && (trigger === "cash_refund" || trigger === "day_end")) await logDrawerMovement(base44, user.id, "drawer_kick", trigger, user, p.id, order_id, reason);
        results.push({ printer_id: p.id, name: p.name, sent: !offline, job_id: job.id });
      }
      return Response.json({ results, note: "Command(s) sent (drawer status not confirmed by hardware)" });
    }

    // ── Retry a failed job. Drawer jobs are never retried past their expiry —
    // a drawer opening late, unattended, is a security problem.
    if (action === "retry") {
      const { job_id } = body;
      const job = await base44.entities.PrintJob.get(job_id);
      if (!job || (job.vendor_id !== user.id && user.role !== "admin")) return Response.json({ error: "Not found" }, { status: 404 });
      if (job.receipt_type === "drawer" && job.expires_at && new Date(job.expires_at).getTime() < Date.now()) {
        const expired = await base44.entities.PrintJob.update(job.id, { status: "expired", last_error: "Drawer kick expired (>60s) — not fired to avoid an unattended open." });
        return Response.json({ job: expired, expired: true });
      }
      const updated = await base44.entities.PrintJob.update(job.id, { status: "pending", last_error: "", next_attempt_at: new Date().toISOString() });
      return Response.json({ job: updated });
    }

    // ── Mark a job succeeded (browser path confirmation) ──
    if (action === "markSucceeded") {
      const { job_id } = body;
      const job = await base44.entities.PrintJob.get(job_id);
      if (!job || (job.vendor_id !== user.id && user.role !== "admin")) return Response.json({ error: "Not found" }, { status: 404 });
      const updated = await base44.entities.PrintJob.update(job.id, { status: "succeeded", completed_at: new Date().toISOString(), last_error: "" });
      return Response.json({ job: updated });
    }

    // ── Clear / cancel jobs ──
    if (action === "clear") {
      const { status } = body;
      const filter: any = { vendor_id: user.id };
      if (status) filter.status = status;
      const res = await base44.entities.PrintJob.deleteMany(filter);
      return Response.json({ cleared: res });
    }

    // ── Test page ──
    if (action === "testPage") {
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      const profile = Array.isArray(profiles) ? profiles[0] : profiles;
      const width = body.width || "80mm";
      const doc = buildTestPage(profile || {}, width);
      return Response.json({ doc });
    }

    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as any)?.message || "Print service error" }, { status: 500 });
  }
}