import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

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
      quantity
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
        is_multi_branch: is_multi_branch !== false,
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

    return Response.json({ success: true, cards, count: cards.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});