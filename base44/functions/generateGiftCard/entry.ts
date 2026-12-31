import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // C1: only real vendors (or admins) may issue gift cards — not arbitrary
    // signed-in customers. Otherwise a customer could mint a high-balance,
    // multi-branch card and spend it at a real store's POS.
    const isAdmin = user.role === 'admin';
    let isVendor = false;
    if (!isAdmin) {
      const ownProfiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      isVendor = Array.isArray(ownProfiles) && ownProfiles.length > 0;
    }
    if (!isAdmin && !isVendor) {
      return Response.json({ error: 'Only a store can issue gift cards.' }, { status: 403 });
    }

    const body = await req.json();
    const {
      initial_balance,
      currency,
      expiry_date,
      is_multi_branch,
      created_by_branch_id,
      customer_name,
      customer_email,
      customer_phone,
      design_template,
      notes,
      quantity,
      send_email,
      gift_message,
      sender_name
    } = body;

    if (!initial_balance || initial_balance <= 0) {
      return Response.json({ error: 'Initial balance must be greater than 0' }, { status: 400 });
    }

    const count = Math.min(quantity || 1, 100);
    const vendorId = user.id;
    const vendorName = user.vendor_store_name || 'Store';

    // Get vendor currency as fallback
    const vendorCurrency = currency || user.vendor_currency || 'USD';

    const generateCode = () => {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = '';
      for (let i = 0; i < 4; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
      code += '-';
      for (let i = 0; i < 4; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
      code += '-';
      for (let i = 0; i < 4; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
      return code;
    };

    const cards = [];
    for (let i = 0; i < count; i++) {
      const code = generateCode();

      const card = await base44.asServiceRole.entities.GiftCard.create({
        vendor_id: vendorId,
        vendor_name: vendorName,
        code: code,
        initial_balance: initial_balance,
        current_balance: initial_balance,
        currency: vendorCurrency,
        status: 'active',
        expiry_date: expiry_date || null,
        is_multi_branch: is_multi_branch === true,
        created_by_branch_id: created_by_branch_id || null,
        customer_name: customer_name || '',
        customer_email: customer_email || '',
        customer_phone: customer_phone || '',
        design_template: design_template || 'classic',
        notes: notes || '',
        total_redemed: 0
      });

      // Create issuance transaction
      await base44.asServiceRole.entities.GiftCardTransaction.create({
        gift_card_id: card.id,
        gift_card_code: code,
        vendor_id: vendorId,
        vendor_name: vendorName,
        order_id: null,
        order_number: null,
        transaction_type: 'issuance',
        amount: initial_balance,
        balance_after: initial_balance,
        branch_id: created_by_branch_id || null,
        processed_by: user.full_name || user.id,
        customer_name: customer_name || '',
        notes: 'Gift card issued'
      });

      cards.push(card);
    }

    // ── Email the card(s) to the recipient, if asked ──
    // The buyer names the address (a gift can go to someone else), so we only
    // send when send_email is set AND the address looks valid. Issuance already
    // succeeded above — a bad address never fails the cards, it just reports back
    // so the UI can tell the user it wasn't sent.
    let emailed = false;
    let email_error = '';
    if (send_email) {
      const to = String(customer_email || '').trim();
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to);
      if (!emailOk) {
        email_error = 'No valid email address was given, so nothing was sent.';
      } else {
        try {
          const codeList = cards.map((c: any) => c.code).join('\n');
          const valueLine = `${vendorCurrency} ${initial_balance}`;
          const expiryLine = expiry_date ? `\nValid until: ${expiry_date}` : '';
          const fromLine = sender_name
            ? `${sender_name} has sent you a gift card for ${vendorName}!`
            : `You've received a gift card for ${vendorName}!`;
          const messageLine = gift_message ? `\n\n"${gift_message}"\n` : '';
          const multi = cards.length > 1;
          const body2 =
            `Hi ${customer_name || 'there'},\n\n` +
            `${fromLine}${messageLine}\n\n` +
            `${multi ? 'Gift card codes:' : 'Gift card code:'}\n${codeList}\n\n` +
            `Value ${multi ? 'each' : ''}: ${valueLine}${expiryLine}\n\n` +
            `How to use it:\n` +
            `• Online: enter the code at checkout.\n` +
            `• In store: show the code at the counter.\n\n` +
            `Enjoy!\n${vendorName}`;
          await base44.asServiceRole.integrations.Core.SendEmail({
            to,
            subject: `Your gift card for ${vendorName} 🎁`,
            body: body2,
          });
          emailed = true;
        } catch (e: any) {
          email_error = e?.message || 'The gift card was created but the email could not be sent.';
        }
      }
    }

    return Response.json({ success: true, cards, count: cards.length, emailed, email_error });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});