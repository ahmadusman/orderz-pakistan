import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { retierVendorWallets } from '../../shared/loyaltyTiers.ts';

// RE-TIER AFTER A LADDER CHANGE — run when a vendor saves their tier thresholds
// (and available for a repair pass).
//
// A member's tier is a function of their current points balance and the
// vendor's ladder, so editing a threshold changes who sits where. Nothing is
// remembered from the old ladder: every wallet is re-derived from the balance it
// holds right now and the ladder that was just saved.
//
// Gated to the owning vendor or an admin, server-side — a vendor can only
// re-tier their own membership.
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const vendor_id = typeof body?.vendor_id === 'string' && body.vendor_id ? body.vendor_id : null;
    if (!vendor_id) return Response.json({ error: 'vendor_id is required' }, { status: 400 });
    if (user.role !== 'admin' && user.id !== vendor_id) {
      return Response.json({ error: 'Not authorized for this store' }, { status: 403 });
    }

    const result = await retierVendorWallets(base44, {
      vendor_id,
      max_wallets: Number(body?.max_wallets) || 5000,
    });

    return Response.json({ ok: true, vendor_id, ...result });
  } catch (error) {
    console.error('recalcLoyaltyTiers error:', error);
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}