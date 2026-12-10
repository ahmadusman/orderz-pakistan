import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { acceptReferral, findWalletForUser } from '../../shared/loyaltyBonuses.ts';

// ACCEPT A REFERRAL CODE — the customer-facing half of the referral program.
//
// The signed-in customer enters a friend's code. This records it as PENDING on
// their own wallet (found by their account, never by a typed phone), validating
// that the code exists in this store, that it is not their own, that they have
// not already been referred, and that they are a NEW customer (no order yet).
// No points move here: the bonus is paid to both parties on their first
// qualifying order, by settleReferralBonus inside creditOrderPoints.
//
// Balances are only ever moved server-side, so the wallet rows stay vendor+admin
// restricted and the customer's identity is the session, not a value they send.
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const vendor_id = typeof body?.vendor_id === 'string' && body.vendor_id ? body.vendor_id : null;
    if (!vendor_id) return Response.json({ error: 'vendor_id is required' }, { status: 400 });

    const wallet = await findWalletForUser(base44, { vendor_id, user_id: user.id });
    if (!wallet) {
      return Response.json({ error: 'Open your loyalty card first, then add a code.' }, { status: 404 });
    }

    const result = await acceptReferral(base44, {
      wallet,
      referral_code: body?.referral_code,
    });

    if (!result.ok) {
      return Response.json({ error: result.message, code: result.code }, { status: result.status });
    }

    return Response.json({
      ok: true,
      referrer_name: result.referrer_name,
      bonus_points: result.bonus_points,
    });
  } catch (error) {
    console.error('acceptReferral error:', error);
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}