// Atomic per-vendor-per-day token + order-number generator.
//
// Every order in the system — online, POS/counter, kiosk, table — gets ONE
// short, human-readable identifier that serves as BOTH its `order_token` and
// its `order_number`. Format: a single source prefix letter + a zero-padded
// daily sequence (P001, K015, T042, O104). This keeps the number simple and
// short across Order Management, POS, KDS, the Token board and receipts, and
// removes the old long/garbled numbers (POS-25315682, ORD-LXK2J3K4).
//
// The counter is atomic across concurrent requests via $inc + $push on a
// shared OrderCounter document (one per vendor + source + UTC day). Extracting
// it here lets the standalone generateOrderToken endpoint and the
// createOrder / managePOSTerminal order creators share one source of truth.

export const TOKEN_PREFIX: Record<string, string> = {
  counter: 'P',
  kiosk: 'K',
  table: 'T',
  online: 'O',
};

export interface TokenResult {
  token: string;        // padded sequence, e.g. "001"
  prefix: string;        // e.g. "P"
  full_token: string;    // e.g. "P001" — used as both order_token and order_number
  queue_number: number;  // e.g. 1
}

export async function generateToken(
  base44: any,
  vendor_id: string,
  order_source: string
): Promise<TokenResult> {
  const prefix = TOKEN_PREFIX[order_source] || 'P';

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const dateStr = today.toISOString().split('T')[0];

  const requestId = crypto.randomUUID();

  for (let attempt = 0; attempt < 10; attempt++) {
    let counters = await base44.asServiceRole.entities.OrderCounter.filter({
      vendor_id, order_source, date: dateStr,
    });

    if (counters.length === 0) {
      try {
        await base44.asServiceRole.entities.OrderCounter.create({
          vendor_id, order_source, date: dateStr, counter: 0, claims: [],
        });
      } catch {
        // concurrent first-of-day create — re-read below
      }
      counters = await base44.asServiceRole.entities.OrderCounter.filter({
        vendor_id, order_source, date: dateStr,
      });
    }

    if (counters.length === 0) {
      throw new Error('Failed to initialize order counter');
    }

    // Dedup concurrent creations: keep the earliest, delete the rest.
    if (counters.length > 1) {
      counters.sort((a: any, b: any) => {
        const dc = new Date(a.created_date).getTime() - new Date(b.created_date).getTime();
        if (dc !== 0) return dc;
        return a.id < b.id ? -1 : 1;
      });
      const canonical = counters[0];
      for (let i = 1; i < counters.length; i++) {
        try {
          await base44.asServiceRole.entities.OrderCounter.delete(counters[i].id);
        } catch { /* already deleted by another request */ }
      }
      counters = [canonical];
    }

    const counterDoc = counters[0];

    // Atomic $inc + $push — each concurrent request gets a unique slot.
    const result = await base44.asServiceRole.entities.OrderCounter.updateMany(
      { id: counterDoc.id },
      { $inc: { counter: 1 }, $push: { claims: requestId } }
    );

    if (result.updated === 0) continue; // counter replaced — retry

    const updated = await base44.asServiceRole.entities.OrderCounter.get(counterDoc.id);
    const index = updated.claims ? updated.claims.indexOf(requestId) : -1;

    if (index >= 0) {
      const nextNum = index + 1;
      const paddedNum = String(nextNum).padStart(3, '0');
      const full_token = `${prefix}${paddedNum}`;
      return { token: paddedNum, prefix, full_token, queue_number: nextNum };
    }
    // requestId not found — rare; retry with a fresh id
  }

  throw new Error('Failed to generate token after retries');
}