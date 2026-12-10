// Receipt-queue core shared by thermalPrint (vendor-session auth) and
// managePOSTerminal (terminal-token auth). Both surfaces must build receipt
// docs, create PrintJob queue records, and apply the payment-completion
// cash-drawer kick with identical rules — this module is the single source
// of that behavior.
import { buildKitchenTicket, buildCustomerReceipt, buildRiderSlip } from "./receiptLayout.ts";
import { encodeDoc, toBase64, hasNonLatin, drawerKickBytes } from "./escpos.ts";
import { businessDayWindow, parseRollover, resolveSettings } from "./businessDay.ts";

// ESC/POS drawer-kick connector pin: "pin2" → 0, "pin5" → 1.
export function drawerPinNum(pin?: string): 0 | 1 { return pin === "pin5" ? 1 : 0; }

// Decide whether a completed payment should kick the drawer, per vendor triggers.
// card = anything that is not cash (card, wallet, paypal, bank, …). Split payments
// with any cash portion count as cash (the caller passes has_cash).
export function shouldKick(s: any, paymentMethod?: string, hasCash?: boolean): { kick: boolean; trigger: "cash_sale" | "card_sale" | null } {
  const isCash = hasCash || (paymentMethod || "cash") === "cash";
  if (isCash && s.drawer_on_cash !== false) return { kick: true, trigger: "cash_sale" };
  const isCard = !isCash;
  if (isCard && s.drawer_on_card === true) return { kick: true, trigger: "card_sale" };
  return { kick: false, trigger: null };
}

export const DRAWER_TTL_MS = 60 * 1000; // a drawer opening >60s late is a security risk

export function bizDayStart(vendorTz: string, rollover: string): string {
  const r = parseRollover(rollover);
  return businessDayWindow(new Date(), vendorTz || "UTC", r).start.toISOString();
}

// Log a drawer event as a CashMovement (amount 0 — the underlying sale/refund is
// the cash change; the drawer kick is pure audit). Never double-counted.
export async function logDrawerMovement(base44: any, vendorId: string, type: "drawer_kick" | "drawer_nosale", trigger: string, actor: any, printerId?: string, orderId?: string, note?: string) {
  const vendor = actor || {};
  const ds = resolveSettings((vendor as any).day_end_settings);
  try {
    await base44.asServiceRole.entities.CashMovement.create({
      vendor_id: vendorId,
      type,
      direction: "out",
      amount: 0,
      drawer_trigger: trigger,
      printer_id: printerId || null,
      order_id: orderId || null,
      actor_id: vendor.id || null,
      actor_name: vendor.full_name || null,
      note: note || null,
      business_day_start: bizDayStart((vendor as any).vendor_timezone || "UTC", ds.day_rollover_time),
    });
  } catch {}
}

export const ROLE_BY_EVENT: Record<string, ("kitchen" | "receipt" | "rider")[]> = {
  received: ["kitchen"],
  accepted: ["kitchen", "receipt"],
  completed: ["receipt"],
  rider_assigned: ["rider"],
  manual: ["kitchen", "receipt", "rider"],
};

export function deriveReceiptTypes(event: string, settings: any): ("kitchen" | "receipt" | "rider")[] {
  const s = settings || {};
  const out: ("kitchen" | "receipt" | "rider")[] = [];
  if (event === "received" && s.kitchen_trigger === "received") out.push("kitchen");
  if (event === "accepted") {
    if (s.kitchen_trigger === "accepted") out.push("kitchen");
    if (s.receipt_trigger === "accepted") out.push("receipt");
  }
  if (event === "completed" && s.receipt_trigger === "completed") out.push("receipt");
  if (event === "rider_assigned" && s.rider_trigger === "assignment") out.push("rider");
  return out;
}

// Build and enqueue print jobs for an order: one job per matching printer per
// receipt type (honouring copy counts), plus the payment-completion cash-drawer
// kick (standalone drawer jobs when no receipt carried it, with audit
// movements). The caller validates auth + ownership first; everything here
// runs service-role against the already-validated vendorId.
//
// Returns what the caller needs to report honestly: the created jobs, the
// resolved receipt types, the vendor's active printers (empty = none
// configured at all), and the drawer-kick summary.
export async function enqueueReceipts(base44: any, opts: {
  vendorId: string;
  order: any;
  event: string;
  receiptTypes?: ("kitchen" | "receipt" | "rider")[];
  triggeredBy?: string;
  isReprint?: boolean;
  isChanged?: boolean;
  isBill?: boolean;
  paymentMethod?: string;
  hasCash?: boolean;
  taxId?: string;
  taxIdLabel?: string;
  actor?: any;
}): Promise<{ created: any[]; types: any[]; printers: any[]; drawer: { trigger: string; printers: number } | null }> {
  const { vendorId, order, event } = opts;

  const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
  const profile = Array.isArray(profiles) ? profiles[0] : profiles;
  const settingsList = await base44.asServiceRole.entities.PrintSettings.filter({ vendor_id: vendorId });
  const settings = (settingsList && settingsList[0]) || {};
  const printers = (await base44.asServiceRole.entities.Printer.filter({ vendor_id: vendorId, is_active: true })) || [];

  const want: ("kitchen" | "receipt" | "rider")[] =
    (opts.receiptTypes && opts.receiptTypes.length ? opts.receiptTypes : deriveReceiptTypes(event, settings)) as any;

  const width = (profile && profile.design_config && profile.design_config.paper_width) || "80mm";
  const templates = settings.templates || {};

  // Drawer-kick decision for a completed payment. The kick rides in the same
  // receipt job when one is printed at completion; otherwise a standalone
  // drawer job is queued so the drawer still opens at payment time.
  const kick = event === "payment_completed"
    ? shouldKick(settings, opts.paymentMethod || order.payment_method, opts.hasCash)
    : { kick: false, trigger: null };
  const drawerPrinters = kick.kick
    ? printers.filter((p: any) => p.cash_drawer && Array.isArray(p.roles) && p.roles.includes("receipt"))
    : [];
  const receiptPrintedFor = new Set<string>();

  const created: any[] = [];
  // Roster cache for the rider-slip fallback: legacy assignments carry only
  // delivery_rider_id, so the slip resolves the name from the roster (same
  // fallback as the Order Management rider section).
  let ridersCache: any[] | null = null;
  for (const rt of want) {
    const printersForType = printers.filter((p: any) => Array.isArray(p.roles) && p.roles.includes(rt));
    for (const p of printersForType) {
      let doc: any = null;
      if (rt === "kitchen") doc = buildKitchenTicket(order, profile || {}, width, { is_reprint: !!opts.isReprint, is_changed: !!opts.isChanged, templates });
      else if (rt === "receipt") doc = buildCustomerReceipt(order, profile || {}, width, { is_reprint: !!opts.isReprint, templates, taxId: opts.taxId || "", taxIdLabel: opts.taxIdLabel || "", kickDrawer: kick.kick && p.cash_drawer, isBill: !!opts.isBill });
      else {
        if (order.delivery_rider_id && !order.delivery_rider_name && ridersCache === null) {
          try { ridersCache = await base44.asServiceRole.entities.DeliveryRider.filter({ vendor_id: vendorId }) || []; }
          catch { ridersCache = []; }
        }
        doc = buildRiderSlip(order, profile || {}, width, { templates, riders: ridersCache || [] });
      }

      const copies = Math.max(1, Math.min(3, Number(p.copies) || 1));
      const needsImage = p.char_mode === "image" || hasNonLatin((order.items || []).map((i: any) => i.name).join(" "));
      const drawerOpts = p.cash_drawer ? { pin: drawerPinNum(p.drawer_pin), pulseOn: p.drawer_pulse_on, pulseOff: p.drawer_pulse_off } : undefined;
      const bytes = p.connection === "network" && !needsImage ? toBase64(encodeDoc(doc, drawerOpts)) : "";

      for (let c = 0; c < copies; c++) {
        const job = await base44.asServiceRole.entities.PrintJob.create({
          vendor_id: vendorId,
          order_id: order.id,
          order_number: order.order_number,
          printer_id: p.id,
          printer_name: p.name,
          printer_connection: p.connection,
          receipt_type: rt,
          status: "pending",
          attempts: 0,
          next_attempt_at: new Date().toISOString(),
          layout: doc,
          bytes_base64: bytes,
          is_reprint: !!opts.isReprint,
          is_changed: !!opts.isChanged,
          triggered_by: opts.triggeredBy || "auto",
        });
        created.push(job);
      }
      // Remember which printers got a receipt-with-kick so we don't double-kick.
      if (rt === "receipt" && kick.kick && p.cash_drawer) receiptPrintedFor.add(p.id);
    }
  }

  // Standalone drawer jobs for cash-drawer printers that did not print a
  // receipt at completion (e.g. receipt_trigger != completed). Never created
  // for browser (OS-dialog) printers — a dialog cannot drive a drawer.
  // Network printers get the kick via the local bridge; bluetooth/usb printers
  // get it via the browser bridge (the kick rides the printer's data stream).
  if (kick.kick) {
    for (const p of drawerPrinters) {
      if (receiptPrintedFor.has(p.id)) continue;
      if (p.connection !== "network" && p.connection !== "bluetooth" && p.connection !== "usb") continue;
      const bytes = toBase64(drawerKickBytes(drawerPinNum(p.drawer_pin), p.drawer_pulse_on, p.drawer_pulse_off));
      const job = await base44.asServiceRole.entities.PrintJob.create({
        vendor_id: vendorId,
        order_id: order.id,
        order_number: order.order_number,
        printer_id: p.id,
        printer_name: p.name,
        printer_connection: p.connection,
        receipt_type: "drawer",
        drawer_trigger: kick.trigger,
        status: "pending",
        attempts: 0,
        next_attempt_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + DRAWER_TTL_MS).toISOString(),
        bytes_base64: bytes,
        triggered_by: opts.triggeredBy || "auto",
      });
      created.push(job);
    }
    // Audit log: one drawer_kick movement per kicked printer.
    for (const p of drawerPrinters) {
      await logDrawerMovement(base44, vendorId, "drawer_kick", kick.trigger || "cash_sale", opts.actor, p.id, order.id);
    }
  }

  return {
    created,
    types: want,
    printers,
    drawer: kick.kick ? { trigger: kick.trigger, printers: drawerPrinters.length } : null,
  };
}