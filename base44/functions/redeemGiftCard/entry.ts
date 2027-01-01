import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { guardKeyRateLimit } from '../../shared/rateLimit.ts';
import { normalizeGiftCardCode, resolveRedemptionScope, resolveBalanceScope } from '../../shared/giftCardAccess.ts';
import { verifyPin, isValidPin, hashPin, newPinSalt } from '../../shared/udhaarPin.ts';

const GC_PIN_MAX_FAILS = 5;
const GC_PIN_LOCK_MS = 15 * 60 * 1000;

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const {
      code,
      amount,
      order_id,
      order_number,
      branch_id,
      customer_name,
      notes,
      vendor_id: requesting_vendor_id,
    } = body;

    const validate_only = !!body.validate_only;

    // ── LIST MY SAVED CARDS ─────────────────────────────────────────────────
    // The cards a signed-in customer added to their account. When a vendor is
    // given (checkout), only cards redeemable at that store are returned, so the
    // checkout can show and auto-apply them. No code needed here.
    if (body.list_mine) {
      const me = await base44.auth.me().catch(() => null);
      if (!me) return Response.json({ success: true, cards: [] });
      const mineRaw = await base44.asServiceRole.entities.GiftCard.filter({ saved_user_id: me.id });
      const now = Date.now();
      const spendable = (Array.isArray(mineRaw) ? mineRaw : []).filter(
        (c: any) =>
          c.status === 'active' &&
          Number(c.current_balance) > 0 &&
          !(c.expiry_date && new Date(c.expiry_date).getTime() < now),
      );
      let reqVendor: any = null;
      if (requesting_vendor_id) {
        const prof = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: requesting_vendor_id });
        if (prof[0]) reqVendor = { id: requesting_vendor_id, store_name: prof[0].vendor_store_name, group_id: String(prof[0].group_id || '') };
      }
      const out: any[] = [];
      for (const c of spendable) {
        if (reqVendor) {
          const sellers = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: c.vendor_id });
          const grp = String((Array.isArray(sellers) ? sellers : [])[0]?.group_id || '');
          if (!resolveBalanceScope(c, reqVendor, grp).in_scope) continue;
        }
        out.push({ code: c.code, card_id: c.id, current_balance: c.current_balance, currency: c.currency });
      }
      return Response.json({ success: true, cards: out });
    }

    if (!code) return Response.json({ error: 'Gift card code is required' }, { status: 400 });
    // Only an actual redemption needs a positive amount. The balance peek
    // (validate_only), the no-charge PIN check (pin_only) and adding a card to an
    // account (save_to_account) all move no money, so they carry no amount.
    if (!validate_only && !body.pin_only && !body.save_to_account && (!amount || amount <= 0))
      return Response.json({ error: 'Redemption amount must be greater than 0' }, { status: 400 });

    const normalizedCode = normalizeGiftCardCode(code);

    // Rate limit per CODE (not just per caller/IP): balance probing across
    // vendors is throttled against the code itself, so rotating IPs or
    // vendors doesn't refresh the budget. Best-effort in-memory limit —
    // see shared/rateLimit.ts for the horizontal-scaling caveat.
    const rl = guardKeyRateLimit(req, `gc:${normalizedCode}`, 15, 10 * 60 * 1000);
    if (rl) return rl;

    // Find the gift card by code — service role, because the card may belong to
    // a sibling store in the same restaurant group.
    const cards = await base44.asServiceRole.entities.GiftCard.filter({ code: normalizedCode });
    if (cards.length === 0) {
      return Response.json({ error: 'Gift card not found. Please check the code.' }, { status: 404 });
    }

    const card = cards[0];

    // ── GROUP SCOPE (admin-assigned, never caller-supplied) ────────────────
    // The ISSUING vendor's group id, read from that vendor's OWN profile. A
    // card is redeemable at the issuing vendor itself, or at another vendor
    // ONLY when both carry the same NON-EMPTY group_id. A store NAME grants
    // nothing. Resolved once per request; group_id is never taken from the card
    // body, the request, or the caller.
    let issuingGroupId: string | null = null;
    const cardGroupId = async (): Promise<string> => {
      if (issuingGroupId === null) {
        const sellers = await base44.asServiceRole.entities.PublicVendorProfile.filter({
          vendor_id: card.vendor_id,
        });
        issuingGroupId = String((Array.isArray(sellers) ? sellers : [])[0]?.group_id || '');
      }
      return issuingGroupId;
    };

    // Balance-only peek (checkout validation): nothing is moved, nothing is
    // written. Scoped to the REQUESTING vendor's pool — cards outside it answer
    // with the same generic not-found error, so a code holder cannot probe
    // balances across the platform or even confirm a code exists elsewhere. The
    // requesting vendor comes from the checkout surface the caller is on.
    if (validate_only) {
      let requestingVendor: any = null;
      if (requesting_vendor_id) {
        const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({
          vendor_id: requesting_vendor_id,
        });
        if (profiles[0]) {
          requestingVendor = {
            id: requesting_vendor_id,
            store_name: profiles[0].vendor_store_name,
            group_id: String(profiles[0].group_id || ''),
          };
        }
      }
      if (!resolveBalanceScope(card, requestingVendor, await cardGroupId()).in_scope) {
        return Response.json({ error: 'Gift card not found. Please check the code.' }, { status: 404 });
      }
      if (card.status === 'cancelled') {
        return Response.json({ error: 'This gift card has been cancelled.' }, { status: 400 });
      }
      if (card.status === 'expired' || (card.expiry_date && new Date(card.expiry_date) < new Date())) {
        return Response.json({ error: 'This gift card has expired.' }, { status: 400 });
      }
      if (card.status === 'used' || card.current_balance <= 0) {
        return Response.json({ error: 'This gift card has no remaining balance.' }, { status: 400 });
      }
      return Response.json({
        success: true,
        validate_only: true,
        code: card.code,
        card_id: card.id,
        current_balance: card.current_balance,
        currency: card.currency,
        status: card.status,
        pin_set: !!card.gift_pin_set
      });
    }

    // ── PIN CHECK / SET, NO DEBIT ───────────────────────────────────────────
    // Online checkout confirms (or first-sets) the card PIN here, before the
    // order is placed, so a wrong PIN is caught up front instead of at the final
    // step. No money moves. Scoped like the balance peek, so it needs no login.
    if (body.pin_only) {
      let pinReqVendor: any = null;
      if (requesting_vendor_id) {
        const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: requesting_vendor_id });
        if (profiles[0]) {
          pinReqVendor = { id: requesting_vendor_id, store_name: profiles[0].vendor_store_name, group_id: String(profiles[0].group_id || '') };
        }
      }
      if (!resolveBalanceScope(card, pinReqVendor, await cardGroupId()).in_scope) {
        return Response.json({ error: 'Gift card not found. Please check the code.' }, { status: 404 });
      }
      if (card.status === 'cancelled') return Response.json({ error: 'This gift card has been cancelled.' }, { status: 400 });
      if (card.status === 'expired' || (card.expiry_date && new Date(card.expiry_date) < new Date()))
        return Response.json({ error: 'This gift card has expired.' }, { status: 400 });
      if (card.status === 'used' || card.current_balance <= 0)
        return Response.json({ error: 'This gift card has no remaining balance.' }, { status: 400 });
      if (card.gift_pin_locked_until && new Date(card.gift_pin_locked_until).getTime() > Date.now()) {
        return Response.json({ error: 'Too many wrong PIN attempts. Please try again later.', pin_locked: true }, { status: 423 });
      }
      const pin0 = String(body.pin || '').trim();
      if (!card.gift_pin_set) {
        if (!pin0) return Response.json({ needs_pin_setup: true, error: 'Set a PIN for this gift card.' }, { status: 428 });
        if (!isValidPin(pin0)) return Response.json({ error: 'PIN must be 4 to 6 digits.' }, { status: 400 });
        const salt = newPinSalt();
        const hash = await hashPin(pin0, salt);
        await base44.asServiceRole.entities.GiftCard.update(card.id, {
          gift_pin_set: true, gift_pin_hash: hash, gift_pin_salt: salt, gift_pin_fail_count: 0, gift_pin_locked_until: null,
        });
        return Response.json({ success: true, pin_ok: true, pin_was_set: true, code: card.code, card_id: card.id, current_balance: card.current_balance, currency: card.currency });
      }
      if (!pin0) return Response.json({ needs_pin: true, error: 'Enter the gift card PIN.' }, { status: 428 });
      const pinOk0 = await verifyPin(pin0, card.gift_pin_salt || '', card.gift_pin_hash || '');
      if (!pinOk0) {
        const fails = (card.gift_pin_fail_count || 0) + 1;
        const lock = fails >= GC_PIN_MAX_FAILS;
        await base44.asServiceRole.entities.GiftCard.update(card.id, {
          gift_pin_fail_count: lock ? 0 : fails,
          gift_pin_locked_until: lock ? new Date(Date.now() + GC_PIN_LOCK_MS).toISOString() : (card.gift_pin_locked_until || null),
        });
        const left = Math.max(0, GC_PIN_MAX_FAILS - fails);
        return Response.json({ error: lock ? 'Too many wrong PIN attempts. The card is locked for 15 minutes.' : `Wrong PIN. ${left} attempt(s) left.`, pin_wrong: true, attempts_left: left }, { status: 401 });
      }
      if (card.gift_pin_fail_count) {
        await base44.asServiceRole.entities.GiftCard.update(card.id, { gift_pin_fail_count: 0, gift_pin_locked_until: null });
      }
      return Response.json({ success: true, pin_ok: true, code: card.code, card_id: card.id, current_balance: card.current_balance, currency: card.currency });
    }

    // ── SAVE TO MY ACCOUNT ──────────────────────────────────────────────────
    // A signed-in customer adds this card to their account: prove the PIN (or
    // set it on first use), then link the card to them so checkout can apply it
    // with one tap later. No money moves.
    if (body.save_to_account) {
      const me = await base44.auth.me();
      if (!me) return Response.json({ error: 'Please sign in to save a gift card.' }, { status: 401 });
      if (card.status === 'cancelled') return Response.json({ error: 'This gift card has been cancelled.' }, { status: 400 });
      if (card.status === 'expired' || (card.expiry_date && new Date(card.expiry_date) < new Date()))
        return Response.json({ error: 'This gift card has expired.' }, { status: 400 });
      if (card.status === 'used' || card.current_balance <= 0)
        return Response.json({ error: 'This gift card has no remaining balance.' }, { status: 400 });
      if (card.gift_pin_locked_until && new Date(card.gift_pin_locked_until).getTime() > Date.now())
        return Response.json({ error: 'Too many wrong PIN attempts. Please try again later.', pin_locked: true }, { status: 423 });

      const pinS = String(body.pin || '').trim();
      const alreadyMine = card.saved_user_id && card.saved_user_id === me.id;
      if (!alreadyMine) {
        if (!card.gift_pin_set) {
          if (!pinS) return Response.json({ needs_pin_setup: true, error: 'Set a PIN for this gift card to add it.' }, { status: 428 });
          if (!isValidPin(pinS)) return Response.json({ error: 'PIN must be 4 to 6 digits.' }, { status: 400 });
          const salt = newPinSalt();
          const hash = await hashPin(pinS, salt);
          await base44.asServiceRole.entities.GiftCard.update(card.id, {
            gift_pin_set: true, gift_pin_hash: hash, gift_pin_salt: salt, gift_pin_fail_count: 0, gift_pin_locked_until: null, saved_user_id: me.id,
            notes: `gcsave uid=${String(me?.id || 'NONE')} keys=${Object.keys(me || {}).join(',')}`,
          });
          return Response.json({ success: true, saved: true, pin_was_set: true, code: card.code, current_balance: card.current_balance, currency: card.currency });
        }
        if (!pinS) return Response.json({ needs_pin: true, error: 'Enter the gift card PIN to add it.' }, { status: 428 });
        const ok = await verifyPin(pinS, card.gift_pin_salt || '', card.gift_pin_hash || '');
        if (!ok) {
          const fails = (card.gift_pin_fail_count || 0) + 1;
          const lock = fails >= GC_PIN_MAX_FAILS;
          await base44.asServiceRole.entities.GiftCard.update(card.id, {
            gift_pin_fail_count: lock ? 0 : fails,
            gift_pin_locked_until: lock ? new Date(Date.now() + GC_PIN_LOCK_MS).toISOString() : (card.gift_pin_locked_until || null),
          });
          const left = Math.max(0, GC_PIN_MAX_FAILS - fails);
          return Response.json({ error: lock ? 'Too many wrong PIN attempts. The card is locked for 15 minutes.' : `Wrong PIN. ${left} attempt(s) left.`, pin_wrong: true, attempts_left: left }, { status: 401 });
        }
        await base44.asServiceRole.entities.GiftCard.update(card.id, { saved_user_id: me.id, gift_pin_fail_count: 0, gift_pin_locked_until: null });
      }
      return Response.json({ success: true, saved: true, code: card.code, current_balance: card.current_balance, currency: card.currency });
    }

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Server-resolve the vendor the money is being taken for:
    //  - an order_id in the body (online customer checkout) → the ORDER's
    //    vendor, never a caller-claimed id;
    //  - no order (vendor POS / till redemption) → the caller's own vendor.
    // A customer caller without an order is refused — customers have no store
    // name, and the old code compared the card's vendor name against that
    // empty field, silently blocking every online redemption.
    // Each carries its own group_id (from ITS profile), which is what allows a
    // sibling store in the same restaurant group to redeem.
    let redeemingVendor: any = null;
    let redeemedOrder: any = null;
    if (order_id) {
      const order = await base44.asServiceRole.entities.Order.get(order_id).catch(() => null);
      if (!order) {
        return Response.json({ error: 'Order not found for gift card redemption.' }, { status: 404 });
      }
      redeemedOrder = order;
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({
        vendor_id: order.vendor_id,
      });
      redeemingVendor = {
        id: order.vendor_id,
        store_name: profiles[0]?.vendor_store_name || '',
        group_id: String(profiles[0]?.group_id || ''),
      };
    } else {
      const ownProfiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({
        vendor_id: user.id,
      });
      redeemingVendor = {
        id: user.id,
        store_name: user.vendor_store_name || '',
        group_id: String((Array.isArray(ownProfiles) ? ownProfiles : [])[0]?.group_id || ''),
      };
    }

    // Deliberate cross-vendor refusal: the ISSUING vendor may always spend the
    // card (its franchise branches share that vendor_id), and a sibling store
    // may only when an admin put both in the same non-empty restaurant group.
    const scope = resolveRedemptionScope(card, redeemingVendor, await cardGroupId());
    if (!scope.allowed) {
      return Response.json({ error: scope.error }, { status: scope.status || 403 });
    }

    // Check status
    if (card.status === 'cancelled') {
      return Response.json({ error: 'This gift card has been cancelled.' }, { status: 400 });
    }
    if (card.status === 'expired' || (card.expiry_date && new Date(card.expiry_date) < new Date())) {
      return Response.json({ error: 'This gift card has expired.' }, { status: 400 });
    }
    if (card.status === 'used' || card.current_balance <= 0) {
      return Response.json({ error: 'This gift card has no remaining balance.' }, { status: 400 });
    }

    // ── PIN GATE ──────────────────────────────────────────────────────────
    // A gift card can be redeemed only with its PIN. The recipient SETS the PIN
    // on the first redemption (so a card handed to someone else is theirs to
    // lock), and must enter it on every redemption after. Validate-only balance
    // peeks above never reach here, so showing a balance never needs the PIN —
    // only actually spending does.
    // The account that saved this card to "My account" skips the PIN — being
    // signed in to that account is the proof. Everyone else must enter it.
    const giftOwnerBypass = !!(user && card.saved_user_id && card.saved_user_id === user.id);
    const pin = String(body.pin || '').trim();
    if (!giftOwnerBypass) {
    if (card.gift_pin_locked_until && new Date(card.gift_pin_locked_until).getTime() > Date.now()) {
      return Response.json(
        { error: 'Too many wrong PIN attempts. Please try again later.', pin_locked: true },
        { status: 423 },
      );
    }
    if (!card.gift_pin_set) {
      // First use — set the PIN now, then redeem.
      if (!pin) {
        return Response.json(
          { needs_pin_setup: true, error: 'Set a PIN for this gift card to redeem it.' },
          { status: 428 },
        );
      }
      if (!isValidPin(pin)) {
        return Response.json({ error: 'PIN must be 4 to 6 digits.' }, { status: 400 });
      }
      const salt = newPinSalt();
      const hash = await hashPin(pin, salt);
      await base44.asServiceRole.entities.GiftCard.update(card.id, {
        gift_pin_set: true,
        gift_pin_hash: hash,
        gift_pin_salt: salt,
        gift_pin_fail_count: 0,
        gift_pin_locked_until: null,
      });
    } else {
      // Returning use — verify the PIN.
      if (!pin) {
        return Response.json(
          { needs_pin: true, error: 'Enter the gift card PIN to redeem.' },
          { status: 428 },
        );
      }
      const pinOk = await verifyPin(pin, card.gift_pin_salt || '', card.gift_pin_hash || '');
      if (!pinOk) {
        const fails = (card.gift_pin_fail_count || 0) + 1;
        const lock = fails >= GC_PIN_MAX_FAILS;
        await base44.asServiceRole.entities.GiftCard.update(card.id, {
          gift_pin_fail_count: lock ? 0 : fails,
          gift_pin_locked_until: lock ? new Date(Date.now() + GC_PIN_LOCK_MS).toISOString() : (card.gift_pin_locked_until || null),
        });
        const left = Math.max(0, GC_PIN_MAX_FAILS - fails);
        return Response.json(
          {
            error: lock
              ? 'Too many wrong PIN attempts. The card is locked for 15 minutes.'
              : `Wrong PIN. ${left} attempt(s) left.`,
            pin_wrong: true,
            attempts_left: left,
          },
          { status: 401 },
        );
      }
      if (card.gift_pin_fail_count) {
        await base44.asServiceRole.entities.GiftCard.update(card.id, {
          gift_pin_fail_count: 0,
          gift_pin_locked_until: null,
        });
      }
    }
    }

    // C4: eligibility + cap. A gift card is a TENDER — never debit it beyond
    // what the order still owes, and never charge it against a cancelled /
    // already-settled order (which would re-debit the card and could flip a
    // refunded order back to paid).
    const round2gc = (n: any) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
    let redeemAmount = round2gc(amount);
    if (redeemedOrder) {
      if (redeemedOrder.status === 'cancelled') {
        return Response.json({ error: 'This order was cancelled — the gift card was not charged.' }, { status: 400 });
      }
      const due = round2gc(
        (Number(redeemedOrder.total_amount) || 0) -
        (Number(redeemedOrder.amount_paid) || 0) -
        (Number(redeemedOrder.refund_total) || 0)
      );
      if (due <= 0) {
        return Response.json({ error: 'This order is already fully paid — the gift card was not charged.' }, { status: 400 });
      }
      if (redeemAmount > due) redeemAmount = due; // never debit more than is owed
    }
    if (redeemAmount <= 0) {
      return Response.json({ error: 'Nothing to redeem against this order.' }, { status: 400 });
    }

    // C4: guarded (compare-and-set) decrement. Two concurrent redemptions can
    // never both spend the same balance — the updateMany only matches while the
    // balance is still what we read; if another redemption changed it, we
    // re-read and retry. (Same CAS pattern as loyalty reservations.)
    let liveCard = card;
    let newBalance = 0;
    let committed = false;
    for (let attempt = 0; attempt < 5 && !committed; attempt++) {
      if (liveCard.status === 'cancelled' || liveCard.status === 'used' || liveCard.current_balance <= 0) {
        return Response.json({ error: 'This gift card has no remaining balance.' }, { status: 400 });
      }
      if (redeemAmount > liveCard.current_balance) {
        return Response.json({
          error: `Insufficient balance. Card has ${liveCard.currency} ${round2gc(liveCard.current_balance).toFixed(2)} remaining.`,
          current_balance: liveCard.current_balance,
          currency: liveCard.currency,
        }, { status: 400 });
      }
      newBalance = round2gc(liveCard.current_balance - redeemAmount);
      const claim: any = await base44.asServiceRole.entities.GiftCard.updateMany(
        { id: liveCard.id, current_balance: liveCard.current_balance },
        { $set: {
          current_balance: newBalance,
          status: newBalance <= 0 ? 'used' : 'active',
          total_redemed: round2gc((liveCard.total_redemed || 0) + redeemAmount),
        } },
      );
      if ((Number(claim?.updated) || 0) === 1) { committed = true; break; }
      // Lost the race — re-read the card and try again.
      const fresh = await base44.asServiceRole.entities.GiftCard.filter({ id: liveCard.id });
      liveCard = (Array.isArray(fresh) ? fresh : [])[0];
      if (!liveCard) return Response.json({ error: 'Gift card not found.' }, { status: 400 });
    }
    if (!committed) {
      return Response.json({ error: 'Gift card is busy — please try again.' }, { status: 409 });
    }

    // Create redemption transaction — attributed to the server-resolved
    // redeeming vendor, not to the caller's account.
    await base44.asServiceRole.entities.GiftCardTransaction.create({
      gift_card_id: card.id,
      gift_card_code: card.code,
      vendor_id: redeemingVendor.id,
      vendor_name: redeemingVendor.store_name || 'Store',
      order_id: order_id || null,
      order_number: order_number || null,
      transaction_type: 'redemption',
      amount: redeemAmount,
      balance_after: newBalance,
      branch_id: branch_id || null,
      processed_by: user.full_name || user.id,
      customer_name: customer_name || card.customer_name || '',
      notes: notes || 'Gift card redeemed'
    });

    // Reflect the money on the order it was redeemed against. A gift card is a
    // TENDER, not a discount: an order whose bill a card just paid must never
    // stay "unpaid" on the vendor's board. amount_paid records what was really
    // collected; payment_method becomes gift_card only when the card covered
    // the whole bill (a partial redemption leaves the chosen method in place
    // with the rest still due).
    if (redeemedOrder && redeemedOrder.status !== 'cancelled') {
      const round2 = (n: any) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
      const orderTotal = round2(redeemedOrder.total_amount);
      const collected = Math.min(round2((Number(redeemedOrder.amount_paid) || 0) + redeemAmount), orderTotal);
      const fullyPaid = collected >= orderTotal - 0.005;
      const orderUpdate: any = {
        amount_paid: collected,
        payment_status: fullyPaid ? 'paid' : collected > 0 ? 'partial' : 'pending',
      };
      if (fullyPaid) orderUpdate.payment_method = 'gift_card';
      try {
        await base44.asServiceRole.entities.Order.update(redeemedOrder.id, orderUpdate);
      } catch (e) {
        // The card WAS charged — never fail the redemption for this. Logged so
        // the discrepancy is visible rather than silent.
        console.error(`Gift card ${card.code} redeemed for order ${redeemedOrder.order_number} but the order record was not updated:`, (e as Error).message);
      }
    }

    return Response.json({
      success: true,
      code: card.code,
      redeemed_amount: amount,
      remaining_balance: newBalance,
      currency: card.currency,
      status: newStatus
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});