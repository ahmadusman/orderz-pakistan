// MANUAL PAY-BY-TRANSFER — the money rule for orders the customer pays
// directly into the vendor's own bank account or wallet (bank transfer /
// Interac, Raast, JazzCash, EasyPaisa).
//
// These methods have no gateway: nothing on the platform can know whether the
// money arrived. So the order is created in payment_status
// 'awaiting_verification' and stays there — visible to the vendor, NOT paid,
// NOT workable, NOT kitchen-visible — until the vendor checks their own bank /
// wallet for a transfer carrying the order number in the reference and calls
// verifyManualPayment 'mark_paid'.
//
// THE CASH BOUNDARY (same rule as awaitingPayment / cardPending): cash and
// card-on-delivery are legitimately unpaid and flow to the kitchen at once.
// A manual transfer is NOT in that family for KITCHEN purposes any more — the
// vendor has no proof of the money, so cooking it is a gamble. That is the one
// place these methods differ from bank_transfer's old behaviour.
//
// The frontend twin is src/lib/manualPayments.js (the frontend cannot import
// base44/). Keep the two method lists identical.

export const AWAITING_VERIFICATION_STATUS = "awaiting_verification";

export const MANUAL_TRANSFER_METHODS = ["bank_transfer", "raast", "jazzcash", "easypaisa"];

export const MANUAL_METHOD_LABELS: Record<string, string> = {
  payfast: "PayFast",
  bank_transfer: "Bank Transfer / Interac",
  raast: "Raast",
  jazzcash: "JazzCash",
  easypaisa: "EasyPaisa",
};

export function isManualTransferMethod(method: any): boolean {
  return MANUAL_TRANSFER_METHODS.includes(String(method || "").toLowerCase());
}

export function manualMethodLabel(method: any): string {
  return MANUAL_METHOD_LABELS[String(method || "").toLowerCase()] || "Bank Transfer";
}

export function isAwaitingVerification(order: any): boolean {
  return String(order?.payment_status || "") === AWAITING_VERIFICATION_STATUS;
}

// Forward statuses a manual-transfer order may NOT reach before the money is
// verified. Cancelling stays allowed (the vendor must be able to bin a
// transfer that never arrived), and so does staying where it is.
export const WORK_FORWARD_STATUSES = [
  "confirmed",
  "preparing",
  "ready",
  "out_for_delivery",
  "delivered",
];

// Server mirror of the workability rule in src/lib/paymentBadge.js. Returns
// null when the transition is allowed, otherwise the 409 body the caller
// returns unchanged.
export function manualVerificationWorkGate(
  order: any,
  targetStatus: string
): { code: string; error: string } | null {
  if (!order) return null;
  if (!isAwaitingVerification(order)) return null;
  if (!WORK_FORWARD_STATUSES.includes(targetStatus)) return null;
  return {
    code: "payment_awaiting_verification",
    error:
      "This order is waiting for its bank / wallet transfer to be verified. Confirm the payment in Pending Payments first — it then moves into the normal flow.",
  };
}

// The status an order becomes once the vendor confirms the money arrived:
// a scheduled order stays scheduled (its activation flow runs as normal),
// everything else is accepted (confirmed) — which is what fires the existing
// customer status notification.
export function statusAfterManualVerification(order: any): string {
  return order?.status === "scheduled" ? "scheduled" : "confirmed";
}

// One append-only audit entry. Kept tiny and uniform so the order's
// payment_audit array reads the same whatever wrote it.
export function auditEntry(opts: {
  action: "submitted" | "verified" | "rejected";
  actor_id?: string;
  actor_name?: string;
  // 'system' is a verified gateway callback (PayFast) — not a person, so it is
  // named as such on the trail instead of being attributed to the vendor.
  actor_role: "customer" | "vendor" | "admin" | "system";
  amount?: number;
  method?: string;
  note?: string;
}) {
  return {
    action: opts.action,
    actor_id: opts.actor_id || "",
    actor_name: opts.actor_name || "",
    actor_role: opts.actor_role,
    at: new Date().toISOString(),
    amount: Number(opts.amount) || 0,
    method: opts.method || "",
    note: opts.note || "",
  };
}

export function appendAudit(existing: any, entry: any): any[] {
  return [...(Array.isArray(existing) ? existing : []), entry];
}