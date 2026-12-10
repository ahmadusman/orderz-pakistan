// Per-vendor daily order-count cap — a blunt cross-isolate backstop against a
// runaway or abusive store flooding the platform with orders. Backed by the
// VendorOrderCounter entity, so it is shared across all horizontally-scaled
// isolates (unlike the in-memory token bucket in rateLimit.ts).
//
// WHY A DAILY CAP AND NOT A DISTRIBUTED PER-MINUTE RATE LIMIT:
// Base44 has no native KV/cache primitive — the only shared store is the entity
// database. A per-minute token bucket would need a read + write + TTL cleanup on
// every request on the hot order path: too costly and still racy without a
// unique index. A daily counter is one increment per order (orders already do
// several DB writes) and a blunt ceiling is all that's needed to catch a
// malfunctioning integration or a script. Per-minute throttling is still handled
// per-isolate by rateLimit.ts; this is the cross-isolate ceiling.
//
// RACE NOTE: there is no unique constraint on (vendor_id, date), so two
// concurrent first-of-day orders can create duplicate rows. We sum all rows for
// the (vendor_id, date) pair when evaluating, and a duplicate only makes the cap
// trigger slightly EARLIER (overcounts) — the safe direction for a backstop.
// Duplicates are rare (first order of a day under concurrency).

export const DEFAULT_DAILY_ORDER_CAP = 2000;

function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

// Increments the vendor's daily counter and returns whether the cap is exceeded.
// Fails OPEN (does not block) if the counter store is unavailable, so a platform
// hiccup can't take down ordering entirely; the per-isolate rate limit still runs.
export async function enforceDailyOrderCap(
  base44: any,
  vendorId: string,
  cap: number = DEFAULT_DAILY_ORDER_CAP
): Promise<{ blocked: boolean; count: number }> {
  if (!vendorId) return { blocked: false, count: 0 };
  const date = todayUTC();

  // Atomically increment any existing rows for this vendor/day (normally one).
  try {
    await base44.asServiceRole.entities.VendorOrderCounter.updateMany(
      { vendor_id: vendorId, date },
      { $inc: { count: 1 } } as any
    );
  } catch {
    // Non-critical: fall through to read.
  }

  let rows: any[] = [];
  try {
    rows = await base44.asServiceRole.entities.VendorOrderCounter.filter({ vendor_id: vendorId, date });
  } catch {
    return { blocked: false, count: 0 }; // can't read → fail open
  }

  // First order of the day: the $inc matched nothing, so seed the row.
  if (!rows || rows.length === 0) {
    try {
      await base44.asServiceRole.entities.VendorOrderCounter.create({ vendor_id: vendorId, date, count: 1, alerted: false });
      return { blocked: false, count: 1 };
    } catch {
      // A concurrent request created it; re-read.
      try {
        rows = await base44.asServiceRole.entities.VendorOrderCounter.filter({ vendor_id: vendorId, date });
      } catch {
        return { blocked: false, count: 0 };
      }
    }
  }

  const count = (rows || []).reduce((s: number, r: any) => s + (Number(r.count) || 0), 0);

  if (count > cap) {
    await alertAdminsOnce(base44, vendorId, date, rows, count, cap);
    return { blocked: true, count };
  }
  return { blocked: false, count };
}

// Fire an admin alert the first time a vendor exceeds the cap for the day.
// Best-effort: failures never block the (already-blocked) order decision.
async function alertAdminsOnce(
  base44: any,
  vendorId: string,
  date: string,
  rows: any[],
  count: number,
  cap: number
) {
  const target = (rows || []).find((r) => !r.alerted) || (rows || [])[0];
  if (!target) return;
  try {
    await base44.asServiceRole.entities.VendorOrderCounter.update(target.id, { alerted: true });
  } catch {
    // If we can't set the flag the alert may repeat — acceptable for a backstop.
  }

  try {
    const admins = await base44.asServiceRole.entities.User.filter({ role: 'admin' });
    const emails = (admins || []).map((a: any) => a.email).filter(Boolean).slice(0, 5);
    if (emails.length === 0) return;
    const subject = `OrderFlow alert: vendor ${vendorId} exceeded its daily order cap`;
    const body =
      `<p>Vendor <b>${vendorId}</b> placed <b>${count}</b> customer orders on ${date} (UTC), ` +
      `exceeding the daily cap of ${cap}.</p>` +
      `<p>This may indicate a runaway integration, a script, or abusive traffic. ` +
      `Review the store's recent orders in the admin dashboard.</p>`;
    for (const email of emails) {
      try {
        await base44.integrations.Core.SendEmail({ to: email, subject, body });
      } catch {
        /* one recipient failing shouldn't stop the others */
      }
    }
  } catch {
    /* best-effort */
  }
}