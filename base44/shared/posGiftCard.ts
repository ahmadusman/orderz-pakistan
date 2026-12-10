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
  const newBalance = opts.card.current_balance - amount;
  const newStatus = newBalance <= 0 ? 'used' : 'active';
  await base44.asServiceRole.entities.GiftCard.update(opts.card.id, {
    current_balance: newBalance,
    status: newStatus,
    total_redemed: (opts.card.total_redemed || 0) + amount,
  });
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

export async function validateGiftCardForSale(
  base44: any,
  opts: { vendor_id: string; code: string; amount: number },
): Promise<GiftCardCheck> {
  const normalized = String(opts.code || '').trim().toUpperCase();
  if (!normalized) return { ok: false, status: 400, error: 'Gift card code required' };

  const cards = await base44.asServiceRole.entities.GiftCard.filter({ code: normalized });
  if (cards.length === 0) {
    return { ok: false, status: 400, error: 'Gift card not found. Please check the code.' };
  }

  const gc = cards[0];
  if (gc.vendor_id !== opts.vendor_id && !gc.is_multi_branch) {
    return { ok: false, status: 403, error: 'This gift card can only be used at the issuing store.' };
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
  return { ok: true, card: gc };
}