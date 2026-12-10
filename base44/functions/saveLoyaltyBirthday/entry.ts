import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { findWalletForUser } from '../../shared/loyaltyBonuses.ts';

// SAVE A CUSTOMER'S BIRTHDAY — the input the birthday bonus needs.
//
// Customers cannot write their wallet directly (CustomerLoyalty is vendor+admin
// restricted), so this writes the one field they own, on the wallet their SESSION
// resolves to. Only a real calendar date on or before today is accepted; the
// monthly run (accrueBirthdayBonuses) credits birthday_bonus_points on that
// month/day once per year.
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const vendor_id = typeof body?.vendor_id === 'string' && body.vendor_id ? body.vendor_id : null;
    if (!vendor_id) return Response.json({ error: 'vendor_id is required' }, { status: 400 });

    const birthday = String(body?.birthday || '').trim().slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday);
    const parsed = match ? new Date(`${birthday}T00:00:00Z`) : null;
    const valid = !!match
      && parsed instanceof Date
      && !Number.isNaN(parsed.getTime())
      && parsed.toISOString().slice(0, 10) === birthday
      && birthday <= new Date().toISOString().slice(0, 10);
    if (!valid) {
      return Response.json({ error: 'Enter your birthday as a date on or before today.' }, { status: 400 });
    }

    const wallet = await findWalletForUser(base44, { vendor_id, user_id: user.id });
    if (!wallet) {
      return Response.json({ error: 'Open your loyalty card first, then add your birthday.' }, { status: 404 });
    }

    await base44.asServiceRole.entities.CustomerLoyalty.update(wallet.id, { birthday });

    return Response.json({ ok: true, birthday });
  } catch (error) {
    console.error('saveLoyaltyBirthday error:', error);
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}