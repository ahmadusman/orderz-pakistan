import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { guardRateLimit } from '../../shared/rateLimit.ts';
import { buildQueueFilter, projectQueueToken } from '../../shared/queueDisplay.ts';

// Public, unauthenticated endpoint backing the wall-mounted TokenQueueDisplay.
//
// The board resolves its vendor from ?vendor= and polls continuously all day,
// so this endpoint:
//   - runs as the service role (Order RLS requires a vendor session, which an
//     unattended tablet does not have);
//   - returns ONLY the minimal token/status/table fields (see projectQueueToken);
//   - is rate-limited per IP + per vendor;
//   - caches briefly in-memory to coalesce burst polling.
//
// No customer PII (name, phone, address), no items, no totals ever leave here.

const cache = new Map<string, { data: any; expiresAt: number }>();
const CACHE_TTL = 5 * 1000; // 5s — coalesces a poll-every-5s board without staleness

export default async function(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { vendor_id } = body || {};

    if (!vendor_id || typeof vendor_id !== 'string') {
      return Response.json({ error: 'vendor_id is required' }, { status: 400 });
    }

    // 60 req/min per IP, 600 req/min per vendor — a single board polling every
    // 5s uses ~12/min, leaving headroom for multiple boards / refreshes.
    const rl = guardRateLimit(req, vendor_id, 60, 60 * 1000);
    if (rl) return rl;

    const cached = cache.get(vendor_id);
    if (cached && cached.expiresAt > Date.now()) {
      return Response.json(cached.data, {
        headers: { 'Cache-Control': 'public, max-age=5' },
      });
    }

    const base44 = createClientFromRequest(req);
    const orders = await base44.asServiceRole.entities.Order.filter(
      buildQueueFilter(vendor_id),
      '-created_date',
      100
    );

    const tokens = (orders || []).map(projectQueueToken);
    const data = { orders: tokens };

    cache.set(vendor_id, { data, expiresAt: Date.now() + CACHE_TTL });

    return Response.json(data, {
      headers: { 'Cache-Control': 'public, max-age=5' },
    });
  } catch (error) {
    return Response.json(
      { error: (error as Error).message || 'Internal error' },
      { status: 500 }
    );
  }
}