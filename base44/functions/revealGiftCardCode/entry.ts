import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

// Gift card code reveal with manager authorization.
//
// Gift card codes are money. The dashboard masks them by default; this is the
// one sanctioned path to a full code: a manager-role staff PIN, verified
// server-side against the card's vendor, with every reveal written to
// StaffActivityLog (who revealed it, which card, when) — the same audit
// posture as POS price overrides in managePOSTerminal.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { gift_card_id, manager_pin } = body || {};
    if (!gift_card_id || !manager_pin)
      return Response.json({ error: 'Card and manager PIN required' }, { status: 400 });

    let card: any = null;
    try {
      card = await base44.entities.GiftCard.get(gift_card_id);
    } catch {
      return Response.json({ error: 'Gift card not found' }, { status: 404 });
    }
    if (!card || (card.vendor_id !== user.id && user.role !== 'admin'))
      return Response.json({ error: 'Forbidden' }, { status: 403 });

    // Manager authorization — same rule as POS price overrides: the PIN must
    // belong to an active staff member with the manager role at this vendor.
    const staffMatches = await base44.asServiceRole.entities.Staff.filter({
      vendor_id: card.vendor_id,
      pin_code: String(manager_pin),
      is_active: true,
    });
    const manager = staffMatches[0] || null;
    if (!manager || manager.role !== 'manager')
      return Response.json(
        { error: 'This PIN cannot reveal gift card codes. A manager PIN is required.' },
        { status: 403 }
      );

    const revealedAt = new Date().toISOString();
    await base44.asServiceRole.entities.StaffActivityLog.create({
      vendor_id: card.vendor_id,
      staff_id: manager.id,
      staff_name: manager.name,
      action_type: 'gift_card_code_revealed',
      action_description: `Gift card code revealed (•••• ${String(card.code || '').slice(-4)}) — ${card.customer_name || 'no customer name'}`,
      related_entity_type: 'GiftCard',
      related_entity_id: card.id,
      metadata: { gift_card_code: card.code },
    });

    return Response.json({
      success: true,
      code: card.code,
      revealed_at: revealedAt,
      revealed_by: manager.name,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}