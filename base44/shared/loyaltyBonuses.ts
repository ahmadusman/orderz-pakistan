// LOYALTY BONUSES — the birthday and referral programs.
//
// BIRTHDAY: a scheduled run (base44/workflows/Loyalty Birthday Bonuses.jsonc →
// accrueBirthdayBonuses) credits birthday_bonus_points once per wallet per YEAR,
// on the customer's own birthday month/day. The once-per-year guarantee is a
// guarded claim on CustomerLoyalty.birthday_bonus_year ($ne → set), the same
// compare-and-set the welcome bonus uses — two concurrent runs, or a re-run
// after a crash, credit one time. The bonus is a wallet-level 'bonus' ledger row
// with the year in its idempotency_key, and it re-tiers the member.
//
// REFERRAL: two halves, deliberately apart.
//   1. ACCEPTANCE (acceptReferral, called by the signed-in customer) records the
//      friend's code as a PENDING referral. It validates the code exists, refuses
//      the customer's own code, refuses a customer who is already referred, and
//      refuses anyone who has already ordered — referral codes are for new
//      customers, which is also what stops a code being farmed on an old account.
//   2. SETTLEMENT (settleReferralBonus, called from creditOrderPoints) pays on the
//      customer's FIRST qualifying order: referred_by is written then and both
//      wallets are credited. ONE guarded write on referral_bonus_paid is the
//      gate, so however many orders (or capture paths) follow, the pair is paid
//      exactly once.
// Neither bonus carries an order_id on the referrer's row: like the welcome
// bonus these are wallet-level grants, so an order refund never reverses a
// referral a friend legitimately earned.
//
// Both bonuses move a balance through ONE $inc, then write their ledger row and
// recompute the tier — the same shape as every other loyalty path.

import { recomputeWalletTier } from './loyaltyTiers.ts';
import { normalizeWalletPhone } from './loyaltyWallet.ts';

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function int(v: any): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? n : 0;
}

/** A referral code is compared without spaces or case. */
export function normalizeReferralCode(raw: any): string {
  return String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// One page of an entity, following the SDK's cursor contract. A fake/older
// client that returns a plain array is treated as a single complete page.
async function nextPage(List: any, query: any, cursor: string | null, limit: number) {
  const res: any = await List.filter(query, cursor ? { limit, cursor } : { limit });
  if (Array.isArray(res)) return { items: res, next: null };
  const items = res?.items || [];
  const next = res?.has_more && res?.next_cursor && res.next_cursor !== cursor ? res.next_cursor : null;
  return { items, next };
}

/**
 * The calendar date it is right now in a vendor's timezone — a birthday is the
 * customer's local day, not UTC's. An unknown/invalid timezone falls back to
 * UTC rather than breaking the run.
 */
export function todayInTz(nowMs: number, timeZone?: string): { year: number; month: number; day: number } {
  const at = new Date(Number(nowMs) > 0 ? Number(nowMs) : Date.now());
  const utc = { year: at.getUTCFullYear(), month: at.getUTCMonth() + 1, day: at.getUTCDate() };
  if (!timeZone) return utc;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: String(timeZone),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(at);
    const pick = (type: string) => parts.find((p) => p.type === type)?.value;
    const year = Number(pick('year'));
    const month = Number(pick('month'));
    const day = Number(pick('day'));
    if (year > 0 && month > 0 && day > 0) return { year, month, day };
  } catch {
    // invalid timezone → UTC below
  }
  return utc;
}

/**
 * Does this wallet's birthday fall on `today`? Accepts a date or date-time
 * string. A Feb 29 birthday is celebrated on Feb 28 in a non-leap year, so
 * those customers are never skipped three years out of four.
 */
export function birthdayMatches(birthday: any, today: { year: number; month: number; day: number }): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(birthday ?? '').trim());
  if (!m || !today) return false;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (month === today.month && day === today.day) return true;
  const isLeap = new Date(Date.UTC(today.year, 1, 29)).getUTCDate() === 29;
  return month === 2 && day === 29 && !isLeap && today.month === 2 && today.day === 28;
}

/** Move a wallet up by `points` and write the ledger row that proves it. */
async function postBonus(base44: any, opts: {
  wallet: any;
  points: number;
  description: string;
  idempotency_key: string;
}): Promise<number> {
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;
  const { wallet, points } = opts;

  const inc: any = await Wallet.updateMany({ id: wallet.id }, { $inc: { total_points: points } });
  if (Number(inc?.updated) !== 1) throw new Error('loyalty wallet disappeared before crediting bonus');

  const balance = int((rowsOf(await Wallet.filter({ id: wallet.id }))[0] || {}).total_points);
  await Ledger.create({
    vendor_id: wallet.vendor_id,
    customer_phone: wallet.customer_phone,
    transaction_type: 'bonus',
    points_change: points,
    description: opts.description,
    balance_after: balance,
    idempotency_key: opts.idempotency_key,
  });
  // A bonus is a balance change: the member may have crossed a threshold.
  await recomputeWalletTier(base44, { wallet_id: wallet.id }).catch(() => null);
  return balance;
}

async function reverseBonus(base44: any, walletId: string, points: number) {
  await base44.asServiceRole.entities.CustomerLoyalty
    .updateMany({ id: walletId }, { $inc: { total_points: -Math.abs(points) } })
    .catch(() => {});
}

// ─── Birthday ────────────────────────────────────────────────────────────────

/**
 * Credit every wallet whose birthday is today, once per year.
 * Paged and vendor-scoped so no wallet collection is pulled into one request.
 */
export async function accrueBirthdayBonuses(
  base44: any,
  opts: { vendor_id?: string | null; now_ms?: number; max_wallets?: number } = {}
): Promise<{
  vendors: number;
  wallets_scanned: number;
  credited: number;
  points_awarded: number;
  truncated: boolean;
  awards: any[];
}> {
  const nowMs = Number(opts?.now_ms) > 0 ? Number(opts.now_ms) : Date.now();
  const maxWallets = Math.min(Math.max(int(opts?.max_wallets) || 2000, 1), 10000);

  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Program = base44.asServiceRole.entities.LoyaltyProgram;
  const Profile = base44.asServiceRole.entities.PublicVendorProfile;

  const programQuery: any = { is_active: true };
  if (opts?.vendor_id) programQuery.vendor_id = opts.vendor_id;

  const programs = rowsOf(await Program.filter(programQuery));
  // ONE birthday bonus per vendor, even if several active programs set one.
  const byVendor = new Map<string, number>();
  for (const p of programs) {
    const pts = int(p?.birthday_bonus_points);
    if (!p?.vendor_id || pts <= 0) continue;
    if (!byVendor.has(p.vendor_id)) byVendor.set(p.vendor_id, pts);
  }

  const tzCache = new Map<string, string>();
  const timezoneFor = async (vendor_id: string): Promise<string> => {
    if (tzCache.has(vendor_id)) return tzCache.get(vendor_id) as string;
    let tz = 'UTC';
    try {
      const profile = rowsOf(await Profile.filter({ vendor_id }))[0];
      if (profile?.vendor_timezone) tz = String(profile.vendor_timezone);
    } catch {
      tz = 'UTC';
    }
    tzCache.set(vendor_id, tz);
    return tz;
  };

  let wallets_scanned = 0;
  let credited = 0;
  let points_awarded = 0;
  let truncated = false;
  const awards: any[] = [];

  for (const [vendor_id, points] of byVendor) {
    const today = todayInTz(nowMs, await timezoneFor(vendor_id));
    const seen = new Set<string>();
    let cursor: string | null = null;

    for (;;) {
      const page = await nextPage(Wallet, { vendor_id }, cursor, 200);
      for (const wallet of page.items) {
        if (wallets_scanned >= maxWallets) {
          truncated = true;
          break;
        }
        wallets_scanned++;
        if (!birthdayMatches(wallet?.birthday, today)) continue;

        // ONCE PER YEAR, atomically claimed.
        const claim: any = await Wallet.updateMany(
          { id: wallet.id, birthday_bonus_year: { $ne: today.year } },
          { $set: { birthday_bonus_year: today.year } }
        );
        if (Number(claim?.updated) !== 1) continue;

        try {
          const balance = await postBonus(base44, {
            wallet,
            points,
            description: `Happy birthday! ${points} bonus points (${today.year})`,
            idempotency_key: `birthday:${wallet.id}:${today.year}`,
          });
          credited++;
          points_awarded += points;
          awards.push({ wallet_id: wallet.id, vendor_id, points, balance });
        } catch (error) {
          // No ledger row means no proof of the bonus: put it back and free the
          // year's claim so a later run can credit it properly.
          await reverseBonus(base44, wallet.id, points);
          await Wallet.updateMany(
            { id: wallet.id, birthday_bonus_year: today.year },
            { $set: { birthday_bonus_year: null } }
          ).catch(() => {});
          console.error('[loyaltyBonuses] birthday credit failed:', (error as Error)?.message);
        }
      }
      if (truncated) break;
      const next = page.next;
      if (!next || seen.has(next)) break;
      seen.add(next);
      cursor = next;
    }
    if (truncated) break;
  }

  console.log(
    `[loyaltyBonuses] birthday: ${byVendor.size} program(s), ${wallets_scanned} wallets scanned, ` +
    `${credited} credited, ${points_awarded} points awarded`
  );

  return { vendors: byVendor.size, wallets_scanned, credited, points_awarded, truncated, awards };
}

// ─── Referral ────────────────────────────────────────────────────────────────

/** The signed-in customer's own wallet for one store (they must have opened their card). */
export async function findWalletForUser(
  base44: any,
  opts: { vendor_id?: string | null; user_id?: string | null }
): Promise<any | null> {
  const vendor_id = String(opts?.vendor_id || '');
  const user_id = String(opts?.user_id || '');
  if (!vendor_id || !user_id) return null;
  const rows = rowsOf(
    await base44.asServiceRole.entities.CustomerLoyalty.filter({
      vendor_id,
      customer_user_id: user_id,
    })
  );
  return rows[0] || null;
}

/** The wallet that owns a referral code inside one store, or null. */
export async function findReferralOwner(
  base44: any,
  opts: { vendor_id?: string | null; code?: string | null }
): Promise<any | null> {
  const vendor_id = String(opts?.vendor_id || '');
  const wanted = normalizeReferralCode(opts?.code);
  if (!vendor_id || !wanted) return null;
  const rows = rowsOf(
    await base44.asServiceRole.entities.CustomerLoyalty.filter({
      vendor_id,
      referral_code: { $regex: `^${escapeRegex(wanted)}$` },
    })
  );
  return rows.find((r: any) => normalizeReferralCode(r?.referral_code) === wanted) || null;
}

/** Are these two wallets the same person? (the self-referral test) */
export function sameCustomer(a: any, b: any): boolean {
  if (!a || !b) return false;
  if (a.id && b.id && a.id === b.id) return true;
  if (a.customer_user_id && b.customer_user_id && a.customer_user_id === b.customer_user_id) return true;
  const pa = normalizeWalletPhone(a.phone_normalized || a.customer_phone);
  const pb = normalizeWalletPhone(b.phone_normalized || b.customer_phone);
  return !!pa && pa === pb;
}

export type ReferralAcceptResult =
  | { ok: true; referrer_name: string; bonus_points: number }
  | { ok: false; status: number; code: string; message: string };

/**
 * Record a friend's referral code as PENDING on the customer's wallet. The
 * bonus itself is paid on their first qualifying order (settleReferralBonus), so
 * acceptance can never move points.
 */
export async function acceptReferral(
  base44: any,
  opts: { wallet: any; referral_code?: string | null }
): Promise<ReferralAcceptResult> {
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const wallet = opts?.wallet;
  if (!wallet?.id) {
    return { ok: false, status: 404, code: 'no_wallet', message: 'Open your loyalty card first, then add a code.' };
  }

  const code = normalizeReferralCode(opts.referral_code);
  if (!code) {
    return { ok: false, status: 400, code: 'missing_code', message: 'Enter a referral code.' };
  }

  // Already linked — a code may be used once, by one customer.
  if (wallet.referral_bonus_paid === true || wallet.referred_by) {
    return { ok: false, status: 409, code: 'already_referred', message: 'A referral code is already linked to your account.' };
  }
  if (wallet.pending_referral_code) {
    return { ok: false, status: 409, code: 'already_referred', message: 'A referral code is already linked to your account.' };
  }

  // Referrals are for NEW customers: someone who already ordered is not one.
  if (int(wallet.total_orders) > 0) {
    return {
      ok: false,
      status: 409,
      code: 'not_new_customer',
      message: 'Referral codes are for new customers — your first order has already been placed.',
    };
  }

  const referrer = await findReferralOwner(base44, { vendor_id: wallet.vendor_id, code });
  if (!referrer) {
    return { ok: false, status: 404, code: 'code_not_found', message: 'That referral code was not found.' };
  }
  if (sameCustomer(wallet, referrer)) {
    return { ok: false, status: 400, code: 'self_referral', message: "You can't use your own referral code." };
  }

  // ONE guarded write: two taps can't link two codes, and nothing is stored
  // once the referral has already been settled.
  const claim: any = await Wallet.updateMany(
    {
      id: wallet.id,
      referral_bonus_paid: { $ne: true },
      $or: [
        { pending_referral_code: { $exists: false } },
        { pending_referral_code: null },
        { pending_referral_code: '' },
      ],
    },
    { $set: { pending_referral_code: code } }
  );
  if (Number(claim?.updated) !== 1) {
    return { ok: false, status: 409, code: 'already_referred', message: 'A referral code is already linked to your account.' };
  }

  const program = rowsOf(
    await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: wallet.vendor_id, is_active: true })
  )[0];

  return {
    ok: true,
    referrer_name: String(referrer.customer_name || 'a friend'),
    bonus_points: int(program?.referral_bonus_points),
  };
}

/**
 * Pay the pending referral — called on the customer's FIRST qualifying order
 * (creditOrderPoints). Writes referred_by and credits BOTH wallets, exactly once
 * per referred customer, behind one guarded claim on referral_bonus_paid.
 */
export async function settleReferralBonus(
  base44: any,
  opts: { wallet?: any; program?: any; order_id?: string }
): Promise<{ paid: boolean; points?: number; reason?: string }> {
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const wallet = opts?.wallet;
  const program = opts?.program;
  if (!wallet?.id) return { paid: false, reason: 'no_wallet' };

  const points = int(program?.referral_bonus_points);
  if (points <= 0) return { paid: false, reason: 'no_bonus' };

  const code = normalizeReferralCode(wallet.pending_referral_code);
  if (!code) return { paid: false, reason: 'no_pending_referral' };

  // Resolve the friend BEFORE claiming, so an unusable code never spends the
  // one-time claim. Self-referrals are refused here too, not only at acceptance.
  const referrer = await findReferralOwner(base44, { vendor_id: wallet.vendor_id, code });
  if (!referrer || sameCustomer(wallet, referrer)) return { paid: false, reason: 'referrer_unavailable' };

  // THE GATE: one guarded write flips the referral to paid and records who
  // referred them. Only the caller that wins it credits anybody.
  const claim: any = await Wallet.updateMany(
    { id: wallet.id, referral_bonus_paid: { $ne: true }, pending_referral_code: code },
    { $set: { referral_bonus_paid: true, referred_by: code } }
  );
  if (Number(claim?.updated) !== 1) return { paid: false, reason: 'already_paid' };

  const name = String(wallet.customer_name || 'your friend').trim();
  let credited = 0;
  try {
    await postBonus(base44, {
      wallet,
      points,
      description: `Referral bonus — joined with code ${code}`,
      idempotency_key: `referral:referee:${wallet.id}`,
    });
    credited += points;

    await postBonus(base44, {
      wallet: referrer,
      points,
      description: `Referral bonus — ${name} joined with your code ${code}`,
      idempotency_key: `referral:referrer:${wallet.id}`,
    });
    credited += points;
  } catch (error) {
    // Undo whatever this call moved and free the claim, so a retry can pay both
    // sides cleanly rather than leaving points with no ledger row.
    if (credited > 0) await reverseBonus(base44, referrer.id, points);
    await reverseBonus(base44, wallet.id, points);
    await Wallet.updateMany(
      { id: wallet.id, referral_bonus_paid: true, pending_referral_code: code },
      { $set: { referral_bonus_paid: false, referred_by: null } }
    ).catch(() => {});
    console.error('[loyaltyBonuses] referral credit failed:', (error as Error)?.message);
    return { paid: false, reason: 'credit_failed' };
  }

  return { paid: true, points };
}