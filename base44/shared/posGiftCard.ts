// Gift-card validation shared by the two POS payment paths: the counter
// ring-up (managePOSTerminal create_pos_order) and table-check settlement
// (settle_check). Both used to carry a hand-copied block — the rules must be
// identical or the two payment paths drift apart and a card accepted at the
// till is refused at settlement (or worse, the reverse).
//
// Validation only: it reads the card and refuses it when it is not spendable
// here. The redemption (balance debit + ledger row) stays with the caller,
// because the two paths record different notes and actors.
export type GiftCardCheck =
  | { ok: true; card: any }
  | { ok: false; status: number; error: string };

// Debit the card and file its ledger row. Same rules in both paths; only the
// note and the actor differ, so those are parameters rather than copies.
export async function redeemGiftCardForSale(
  base44: any,
  opts: {
    card: any;
    vendor_id: string;
    vendor_name?: string;
    order_id: string;
    order_number: string;
    amount: number;
    processed_by?: string;
    notes: string;
  },
) {
  const amount = Number(opts.amount) || 0;
  const r2 = (n: any) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
  // C4: guarded (compare-and-set) decrement so two concurrent POS sales can
  // never both spend the same balance. Re-read + retry if another sale moved
  // the balance between our read and our write.
  let live = opts.card;
  let newBalance = 0;
  let committed = false;
  for (let attempt = 0; attempt < 5 && !committed; attempt++) {
    if (!live || live.status === 'cancelled' || live.status === 'used' || live.current_balance <= 0) {
      throw new Error('Gift card has no remaining balance.');
    }
    if (amount > live.current_balance) {
      throw new Error('Insufficient gift card balance.');
    }
    newBalance = r2(live.current_balance - amount);
    const claim: any = await base44.asServiceRole.entities.GiftCard.updateMany(
      { id: live.id, current_balance: live.current_balance },
      { $set: {
        current_balance: newBalance,
        status: newBalance <= 0 ? 'used' : 'active',
        total_redemed: r2((live.total_redemed || 0) + amount),
      } },
    );
    if ((Number(claim?.updated) || 0) === 1) { committed = true; break; }
    const fresh = await base44.asServiceRole.entities.GiftCard.filter({ id: live.id });
    live = (Array.isArray(fresh) ? fresh : [])[0];
  }
  if (!committed) {
    throw new Error('Gift card is busy — please try again.');
  }
  await base44.asServiceRole.entities.GiftCardTransaction.create({
    gift_card_id: opts.card.id,
    gift_card_code: opts.card.code,
    vendor_id: opts.vendor_id,
    vendor_name: opts.vendor_name || 'Store',
    order_id: opts.order_id,
    order_number: opts.order_number,
    transaction_type: 'redemption',
    amount,
    balance_after: newBalance,
    processed_by: opts.processed_by,
    notes: opts.notes,
  });
  return {
    code: opts.card.code,
    redeemed_amount: amount,
    remaining_balance: newBalance,
  };
}

// After a redeem, mark the display's gift-card approval 'consumed' so the same
// approval can't be replayed on a second sale at the same terminal.
export async function clearGiftCardAuth(base44: any, terminal_id: string): Promise<void> {
  if (!terminal_id) return;
  const ent = base44.asServiceRole.entities.CustomerDisplaySession;
  const liveRaw = await ent.filter({ terminal_id, status: 'live' });
  for (const s of (Array.isArray(liveRaw) ? liveRaw : [])) {
    if (s.giftcard_auth && s.giftcard_auth.status === 'approved') {
      try { await ent.update(s.id, { giftcard_auth: { ...s.giftcard_auth, status: 'consumed' } }); } catch { /* best-effort */ }
    }
  }
}

export async function validateGiftCardForSale(
  base44: any,
  opts: { vendor_id: string; code: string; amount: number; terminal_id?: string },
): Promise<GiftCardCheck> {
  const normalized = String(opts.code || '').trim().toUpperCase();
  if (!normalized) return { ok: false, status: 400, error: 'Gift card code required' };

  const cards = await base44.asServiceRole.entities.GiftCard.filter({ code: normalized });
  if (cards.length === 0) {
    return { ok: false, status: 400, error: 'Gift card not found. Please check the code.' };
  }

  const gc = cards[0];
  if (gc.vendor_id !== opts.vendor_id) {
    if (!gc.is_multi_branch) {
      return { ok: false, status: 403, error: 'This gift card can only be used at the issuing store.' };
    }
    // C1: a multi-branch card is valid only within its own restaurant group,
    // never at an unrelated store on the platform.
    const [issuerProfiles, storeProfiles] = await Promise.all([
      base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: gc.vendor_id }),
      base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: opts.vendor_id }),
    ]);
    const issuerGroup = issuerProfiles[0]?.group_id || null;
    const storeGroup = storeProfiles[0]?.group_id || null;
    if (!issuerGroup || !storeGroup || issuerGroup !== storeGroup) {
      return { ok: false, status: 403, error: 'This gift card can only be used at its own store or group.' };
    }
  }
  if (gc.status === 'cancelled') {
    return { ok: false, status: 400, error: 'This gift card has been cancelled.' };
  }
  if (gc.status === 'expired' || (gc.expiry_date && new Date(gc.expiry_date) < new Date())) {
    return { ok: false, status: 400, error: 'This gift card has expired.' };
  }
  if (gc.status === 'used' || gc.current_balance <= 0) {
    return { ok: false, status: 400, error: 'This gift card has no remaining balance.' };
  }
  if (gc.current_balance < opts.amount) {
    return {
      ok: false,
      status: 400,
      error: `Insufficient balance. Card has ${gc.currency} ${gc.current_balance.toFixed(2)} remaining.`,
    };
  }

  // PIN gate (POS): when a terminal is given, the card may be spent only after
  // the customer approved it with their PIN on that terminal's display. The
  // till requests that approval via managePOSTerminal 'giftcard_pin_request'.
  if (opts.terminal_id) {
    const ent = base44.asServiceRole.entities.CustomerDisplaySession;
    const liveRaw = await ent.filter({ terminal_id: opts.terminal_id, status: 'live' });
    const now = Date.now();
    const approved = (Array.isArray(liveRaw) ? liveRaw : []).some(
      (s: any) =>
        s.giftcard_auth &&
        s.giftcard_auth.code === normalized &&
        s.giftcard_auth.status === 'approved' &&
        (!s.giftcard_auth.expires_at || new Date(s.giftcard_auth.expires_at).getTime() > now),
    );
    if (!approved) {
      return { ok: false, status: 428, error: 'Waiting for the customer to approve this gift card with their PIN on their screen.' };
    }
  }

  return { ok: true, card: gc };
}