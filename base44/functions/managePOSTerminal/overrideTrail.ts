// The append-only price-override audit trail, written once per overridden line
// after a POS sale lands: one POSPriceOverride record (the report's source) plus
// one StaffActivityLog entry (the human audit trail).
//
// Extracted from managePOSTerminal's create_pos_order so the sale path stays
// readable — behaviour is unchanged. Both writes are best-effort: an audit
// failure must never block a completed sale.

import { businessDayWindow, parseRollover, resolveSettings } from '../../shared/businessDay.ts';

/** Coarse shift bucket from the wall-clock hour (vendor-local). */
function shiftFromHour(h: number): string {
  if (h >= 6 && h < 14) return 'Morning';
  if (h >= 14 && h < 22) return 'Evening';
  return 'Night';
}

export async function recordOverrideTrail(
  base44: any,
  args: {
    vendor: any;
    terminal: any;
    overrides: any[];
    overrideAuthorizer: any;
    order: any;
    orderNumber: string;
  }
): Promise<void> {
  const { vendor, terminal, overrides, overrideAuthorizer, order, orderNumber } = args;
  if (!overrides?.length) return;

  let sessionId: string | null = null;
  try {
    const openSessions = await base44.asServiceRole.entities.CashSession.filter(
      { vendor_id: terminal.vendor_id, status: 'open' }, '-opened_at', 5
    );
    if (openSessions.length > 0) sessionId = openSessions[0].id;
  } catch { /* cash module optional */ }

  let businessDayStart = new Date().toISOString();
  let shiftLabel = 'Day';
  try {
    const rollover = parseRollover(resolveSettings(vendor?.day_end_settings).day_rollover_time);
    const bdWindow = businessDayWindow(new Date(), vendor?.vendor_timezone || 'UTC', rollover);
    businessDayStart = bdWindow.start.toISOString();
    const hStr = new Date().toLocaleString('en-US', {
      hour: '2-digit',
      hour12: false,
      timeZone: vendor?.vendor_timezone || 'UTC',
    });
    shiftLabel = shiftFromHour(parseInt(hStr, 10) || 0);
  } catch { /* defaults */ }

  for (const ov of overrides) {
    try {
      await base44.asServiceRole.entities.POSPriceOverride.create({
        vendor_id: terminal.vendor_id,
        // Attribute the override to the manager who approved it — the report's
        // "By staff" grouping is per-person, not per-till.
        staff_id: overrideAuthorizer ? overrideAuthorizer.id : terminal.id,
        staff_name: overrideAuthorizer ? overrideAuthorizer.name : terminal.terminal_name || 'POS Terminal',
        terminal_id: terminal.id,
        terminal_name: terminal.terminal_name || '',
        order_id: order.id,
        order_number: orderNumber,
        menu_item_id: ov.menu_item_id,
        item_name: ov.item_name,
        expected_subtotal: ov.expected_subtotal,
        supplied_subtotal: ov.supplied_subtotal,
        delta: ov.delta,
        override_value: ov.override_value,
        quantity: ov.quantity,
        session_id: sessionId,
        shift_label: shiftLabel,
        business_day_start: businessDayStart,
        description: ov.reason
          ? `Reason: ${ov.reason}${ov.authorized_by ? ` — approved by ${ov.authorized_by}` : ''}`
          : undefined,
      });
    } catch { /* never block the sale on audit write failure */ }

    try {
      await base44.asServiceRole.entities.StaffActivityLog.create({
        vendor_id: terminal.vendor_id,
        staff_id: overrideAuthorizer ? overrideAuthorizer.id : terminal.id,
        staff_name: overrideAuthorizer ? overrideAuthorizer.name : terminal.terminal_name || 'POS Terminal',
        action_type: 'price_override',
        action_description: `Manual price override on "${ov.item_name}" (order ${orderNumber})${ov.reason ? ` — ${ov.reason}` : ''}`,
        related_entity_type: 'Order',
        related_entity_id: order.id,
        metadata: {
          order_number: orderNumber,
          amount: ov.delta,
          expected_price: ov.expected_subtotal,
          supplied_price: ov.supplied_subtotal,
          terminal_id: terminal.id,
          terminal_name: terminal.terminal_name || '',
          reason: ov.reason || null,
          authorized_by: ov.authorized_by || null,
          session_id: sessionId,
        },
      });
    } catch { /* audit trail best-effort */ }
  }
}