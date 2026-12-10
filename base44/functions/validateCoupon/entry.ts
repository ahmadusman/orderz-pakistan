import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { guardRateLimit } from '../../shared/rateLimit.ts';

// Public endpoint: a customer entering a coupon code at checkout calls this to
// preview the discount. Returns ONLY public-safe coupon fields — never the full
// record (usage_count, usage_limit, vendor_id stay server-side). The order total
// is recomputed and re-validated server-side in computeOrderTotals, so a spoofed
// preview cannot alter the charged amount. This lets the Coupon entity itself be
// locked to vendor+admin read without breaking the customer checkout flow.
Deno.serve(async (req) => {
  try {
    const body = await req.json().catch(() => ({}));
    const { vendor_id, code } = body || {};
    if (!vendor_id || !code) {
      return Response.json({ valid: false, error: 'vendor_id and code are required' }, { status: 400 });
    }

    const rl = guardRateLimit(req, vendor_id, 30, 60 * 1000);
    if (rl) return rl;

    const base44 = createClientFromRequest(req);

    // Match case-insensitively on trimmed input — the same normalisation the
    // pricing engine (orderPricing.applyCoupon) applies when the order is
    // actually placed, so the checkout preview can never reject a code that
    // the final validation would accept (lowercase entry, stray spaces).
    const normalized = String(code).trim().toLowerCase();
    const coupons = await base44.asServiceRole.entities.Coupon.filter({ vendor_id });
    const c = (coupons || []).find(
      (x: any) => String(x.code || '').trim().toLowerCase() === normalized
    );
    if (!c) return Response.json({ valid: false, error: 'Invalid coupon code' });
    if (!c.is_active) return Response.json({ valid: false, error: 'This coupon is no longer active' });

    const now = new Date();
    if (c.valid_from && new Date(c.valid_from) > now) {
      return Response.json({ valid: false, error: 'This coupon is not active yet' });
    }
    if (c.valid_until && new Date(c.valid_until) < now) {
      return Response.json({ valid: false, error: 'This coupon has expired' });
    }
    if (c.usage_limit != null && (c.usage_count || 0) >= c.usage_limit) {
      return Response.json({ valid: false, error: 'This coupon has reached its usage limit' });
    }

    // Public-safe projection only.
    return Response.json({
      valid: true,
      coupon: {
        code: c.code,
        discount_type: c.discount_type,
        discount_value: c.discount_value,
        maximum_discount: c.maximum_discount ?? null,
        minimum_order: c.minimum_order ?? 0,
        applicable_to: c.applicable_to,
      },
    });
  } catch (error) {
    return Response.json({ valid: false, error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
});