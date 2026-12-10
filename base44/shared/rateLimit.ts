// Best-effort in-memory rate limiting for public (unauthenticated) backend
// functions. The Base44 platform does not provide a native rate-limiting
// primitive for backend functions, so this is a per-isolate token bucket: it
// protects against trivial flooding from a single worker instance but is not
// shared across horizontally-scaled isolates. It is intentionally simple and
// dependency-free.
//
// IMPORTANT: this is NOT a real rate limit — under horizontal scaling each
// isolate keeps its own bucket, so an attacker spread across isolates gets
// up to `N × max` requests per window. The cross-isolate backstop for order
// creation is the per-vendor daily order-count cap in dailyOrderCap.ts (backed
// by the VendorOrderCounter entity — the only shared store Base44 offers). Do
// not mistake this module for protection on its own.

const buckets = new Map<string, { tokens: number; last: number }>();

// Returns true if the request is allowed, false if rate-limited.
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b) {
    b = { tokens: max, last: now };
    buckets.set(key, b);
  }
  const elapsed = now - b.last;
  // Refill proportionally to elapsed time.
  b.tokens = Math.min(max, b.tokens + (elapsed / windowMs) * max);
  b.last = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

// Derive a client IP key from a request, falling back to 'anon'.
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  return "anon";
}

// Combined per-IP + per-vendor guard for public order endpoints.
// Returns null when allowed, or an error Response when rate-limited.
export function guardRateLimit(
  req: Request,
  vendorId: string | undefined,
  max: number,
  windowMs: number
): Response | null {
  const ip = clientIp(req);
  const ipKey = `ip:${ip}`;
  if (!rateLimit(ipKey, max, windowMs)) {
    return Response.json(
      { error: "Too many requests. Please slow down and try again shortly." },
      { status: 429 }
    );
  }
  if (vendorId) {
    const vKey = `vendor:${vendorId}`;
    // Higher per-vendor ceiling so legitimate traffic to one store isn't blocked
    // by a single IP's budget.
    if (!rateLimit(vKey, max * 10, windowMs)) {
      return Response.json(
        { error: "This store is receiving too many requests right now. Please try again shortly." },
        { status: 429 }
      );
    }
  }
  return null;
}

// Per-IP + per-KEY guard, for limits that must attach to the thing being
// probed rather than to the caller — e.g. gift-card balance checks keyed on
// the CODE itself, so rotating callers/vendors doesn't refresh the budget.
// Returns null when allowed, or an error Response when rate-limited.
export function guardKeyRateLimit(
  req: Request,
  key: string,
  max: number,
  windowMs: number
): Response | null {
  const ip = clientIp(req);
  if (!rateLimit(`ip:${ip}`, max, windowMs)) {
    return Response.json(
      { error: "Too many requests. Please slow down and try again shortly." },
      { status: 429 }
    );
  }
  if (key && !rateLimit(`key:${key}`, max, windowMs)) {
    return Response.json(
      { error: "Too many requests. Please slow down and try again shortly." },
      { status: 429 }
    );
  }
  return null;
}