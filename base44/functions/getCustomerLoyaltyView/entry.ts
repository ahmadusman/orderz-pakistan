import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { guardRateLimit } from '../../shared/rateLimit.ts';
import { resolveLoyaltyViewerScope } from '../../shared/loyaltyViewAuth.ts';
import { resolveWallet, findPersonWallets, normalizeWalletPhone } from '../../shared/loyaltyWallet.ts';
import { tierForPoints } from '../../shared/loyaltyTiers.ts';
import { groupScopeId } from '../../shared/restaurantGroup.ts';

// A ~12-digit numeric member code with no leading zero, drawn from crypto —
// the scannable value on the customer's digital loyalty card. The phone number
// is never put on the barcode.
function generateMemberCode(): string {
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  let out = String(1 + (bytes[0] % 9));
  for (let i = 1; i < 12; i++) out += String(bytes[i] % 10);
  return out;
}

// Persist a member code the first time a logged-in customer opens their card,
// then reuse it forever. Retries on the (astronomically unlikely) collision.
async function ensureMemberCode(base44: any, rec: any) {
  if (!rec || rec.member_code) return rec;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateMemberCode();
    const clash = await base44.asServiceRole.entities.CustomerLoyalty.filter({ member_code: code });
    if (clash.length === 0) {
      await base44.asServiceRole.entities.CustomerLoyalty.update(rec.id, { member_code: code });
      return { ...rec, member_code: code };
    }
  }
  return rec;
}

// Customer-facing loyalty view. Identity rules (shared/loyaltyViewAuth.ts):
// the caller must be the vendor who owns the record, an admin, or the
// authenticated customer the record belongs to (bound by customer_user_id on
// the record, or by the phone saved on the caller's own User account). The
// phone number in the request body is NOT proof of identity — an
// unauthenticated or mismatched caller gets NO personal data: customer stays
// null and transactions stay empty. Only the vendor's public program/rewards
// and store name are returned to everyone.
//
// GROUP SCOPE: the program, the reward catalog, the wallet and the ledger are
// keyed by the store's scope id (base44/shared/restaurantGroup.ts) — the
// admin-assigned group when the store belongs to a Restaurant Group, else its
// own vendor id. A member of a group therefore sees the SAME balance and
// history at every member store, and an ungrouped store behaves exactly as
// before. The store details returned (`vendor`) stay the store being viewed.
// The customer is still identified only by their own binding: the pool changes
// WHICH record is theirs, never who may read it.
export default (async (req: Request) => {
  try {
    const body = await req.json().catch(() => ({}));
    const { vendor_id, customer_phone } = body || {};
    if (!vendor_id) {
      return Response.json({ error: 'vendor_id is required' }, { status: 400 });
    }

    const rl = guardRateLimit(req, vendor_id, 30, 60 * 1000);
    if (rl) return rl;

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    const scope = resolveLoyaltyViewerScope(user, vendor_id);

    // The store being viewed (its own public details), then the POOLING SCOPE
    // it belongs to. The scope is never supplied by the caller.
    const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id });
    const scopeId = groupScopeId((Array.isArray(profiles) ? profiles : [])[0] || { vendor_id });

    const [programs, rewards] = await Promise.all([
      base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: scopeId, is_active: true }),
      base44.asServiceRole.entities.LoyaltyReward.filter({ vendor_id: scopeId, is_active: true }, 'points_required', 200),
    ]);

    let customer = null;
    let transactions: any[] = [];
    let claimedElsewhere = false;
    const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
    const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;

    if (scope === 'full') {
      // Vendor owner or admin — may look up any of their customers by phone.
      // Matching is normalized, so either spelling of the number finds the ONE
      // wallet that person has (duplicates are merged on the way).
      if (customer_phone) {
        const found = await resolveWallet(base44, { vendor_id: scopeId, phone: customer_phone, reason: 'vendor lookup' });
        customer = found.wallet;
        if (customer) {
          transactions = await Ledger.filter(
            { vendor_id: scopeId, customer_phone: customer.customer_phone },
            '-created_date',
            50
          );
        }
      }
    } else if (scope === 'own') {
      // Authenticated customer — only their OWN wallet, matched by the
      // server-side binding (customer_user_id) or the phone saved on their own
      // User account. A phone sent in the request body is never proof of
      // identity: it can only ever create (or adopt an unclaimed) wallet FOR
      // this account, never read one that already belongs to someone else.
      const accountPhone = String(user.customer_phone || user.customer_whatsapp || '').trim();
      // The number a JOIN is made with: the account's own when it has one,
      // otherwise the number this customer just typed on the card's join form.
      // It is only ever used to CREATE (or adopt) THEIR wallet — never to look
      // up or claim someone else's.
      const joinPhone = String(user.customer_phone || user.customer_whatsapp || customer_phone || '').trim();
      const found = await resolveWallet(base44, {
        vendor_id: scopeId,
        phone: accountPhone,
        user_id: user.id,
        reason: 'card opened',
      });
      let rec = found.wallet;

      // A wallet already bound to a different account is NOT this caller's,
      // even when the phone matches: the binding wins over the number. No new
      // wallet is created for the same phone either — that would fork (and
      // later re-merge) a wallet that already belongs to someone else.
      if (rec && rec.customer_user_id && rec.customer_user_id !== user.id) {
        rec = null;
        claimedElsewhere = true;
      }

      if (rec && !rec.customer_user_id) {
        // First card view for a wallet the order path created by phone: bind it
        // to this account. Guarded, so a concurrent view cannot overwrite a
        // binding that already exists.
        await Wallet.updateMany(
          {
            id: rec.id,
            // An unbound wallet stores customer_user_id as null, not missing.
            $or: [{ customer_user_id: { $exists: false } }, { customer_user_id: null }],
          },
          { $set: { customer_user_id: user.id } }
        );
        rec = { ...rec, customer_user_id: user.id };
      }

      if (rec) {
        customer = rec;
        transactions = await Ledger.filter(
          { vendor_id: scopeId, customer_phone: rec.customer_phone },
          '-created_date',
          50
        );
      } else if (programs[0] && joinPhone && !claimedElsewhere) {
        // Signing up. The welcome bonus is granted HERE, so the wallet is marked
        // welcomed and creditOrderPoints never grants it again on the first
        // order. The create is followed by a fresh resolve: if the order path
        // created a wallet for this person at the same moment, the two rows
        // collapse into one instead of leaving a duplicate behind.
        // Re-check the number first: a wallet may already exist for it — a guest
        // wallet this customer earned on before signing in, or one bound to a
        // different account. Adopt the unclaimed one; never create a duplicate,
        // and never hand over a wallet another account owns.
        const candidates = await findPersonWallets(base44, {
          vendor_id: scopeId,
          phone: joinPhone,
          user_id: user.id,
        });
        const mine = candidates.find((r: any) => r.customer_user_id === user.id) || null;
        const unclaimed = candidates.find((r: any) => !r.customer_user_id) || null;
        const foreignOwned = candidates.some(
          (r: any) => r.customer_user_id && r.customer_user_id !== user.id
        );
        const adopt = mine || unclaimed;

        if (!adopt && foreignOwned) {
          claimedElsewhere = true;
        } else if (adopt) {
          if (!adopt.customer_user_id) {
            // Bind the guest wallet to this account — guarded, so a concurrent
            // view can never overwrite a binding that already exists.
            await Wallet.updateMany(
              {
                id: adopt.id,
                $or: [{ customer_user_id: { $exists: false } }, { customer_user_id: null }],
              },
              { $set: { customer_user_id: user.id } }
            );
          }
          customer = { ...adopt, customer_user_id: user.id };
          transactions = await Ledger.filter(
            { vendor_id: scopeId, customer_phone: customer.customer_phone },
            '-created_date',
            50
          );
        } else {
          const bonus = Number(programs[0].welcome_bonus_points) || 0;
          await Wallet.create({
            vendor_id: scopeId,
            customer_phone: joinPhone,
            phone_normalized: normalizeWalletPhone(joinPhone),
            customer_user_id: user.id,
            customer_name: user.full_name || '',
            customer_email: user.email || '',
            total_points: bonus,
            welcome_bonus_granted: bonus > 0,
            lifetime_points: 0,
            points_redeemed: 0,
            current_tier: tierForPoints(programs[0], bonus).name,
            total_orders: 0,
            total_spent: 0,
            referral_code: `REF${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
          });
          if (bonus > 0) {
            await Ledger.create({
              vendor_id: scopeId,
              customer_phone: joinPhone,
              transaction_type: 'bonus',
              points_change: bonus,
              description: 'Welcome bonus — joined the loyalty program',
              balance_after: bonus,
            }).catch(() => null);
          }
          const afterCreate = await resolveWallet(base44, {
            vendor_id: scopeId,
            phone: joinPhone,
            user_id: user.id,
            reason: 'signup',
          });
          customer = afterCreate.wallet;
          if (customer) {
            transactions = await Ledger.filter(
              { vendor_id: scopeId, customer_phone: customer.customer_phone },
              '-created_date',
              50
            );
          }
        }
      }
    }
    // scope 'none': unauthenticated — customer stays null, transactions stay empty.

    // First card view mints the member code — for EVERY viewer who can already
    // see this record (the customer themselves, their vendor, or an admin), so
    // the card is never blank just because the code wasn't generated yet.
    if (customer) customer = await ensureMemberCode(base44, customer);

    // requires_login tells the card UI to show a sign-in CTA instead of an
    // empty balance. Balances and the card are only ever returned to a
    // signed-in customer (or their vendor/admin), never to an anonymous caller.
    return Response.json({
      authenticated: !!user,
      requires_login: !user,
      // The phone on this account is already linked to a different account
      // (set in My Account). The UI tells the customer to fix the number —
      // never shows the other account's balance.
      wallet_claimed_by_other: claimedElsewhere,
      vendor: profiles[0]
        ? {
            vendor_store_name: profiles[0].vendor_store_name,
            vendor_logo_url: profiles[0].vendor_logo_url,
            vendor_currency: profiles[0].vendor_currency,
          }
        : null,
      program: programs[0] || null,
      rewards,
      // Points held by a checkout that has not been placed yet are NOT
      // spendable — the dialog offers only what is actually free, so the same
      // points can never back two checkouts.
      available_points: customer
        ? Math.max(0, (Number(customer.total_points) || 0) - (Number(customer.reserved_points) || 0))
        : 0,
      customer,
      transactions,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
});