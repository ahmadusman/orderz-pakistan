// Frontend mirror of base44/shared/trialHealth.ts (server-side only — 403 from the browser).
// Keep in sync with the source of truth. Only the pure logic the vendor-facing
// SetupChecklist needs is mirrored here; admin trial-health stays server-side.

export const SETUP_STEPS = [
  { id: 'menu', title: 'Add your menu items' },
  { id: 'delivery', title: 'Set your delivery zones' },
  { id: 'payments', title: 'Connect your payments' },
  { id: 'design', title: 'Customise your look' },
  { id: 'share', title: 'Share your menu link' },
];

export function isStepDone(stepId, ctx) {
  switch (stepId) {
    case 'menu':
      return (ctx.menuItemCount || 0) >= 1;
    case 'delivery': {
      const p = ctx.vendorProfile;
      if (!p) return false;
      if (ctx.isPickupOnly) return true;
      if (p.vendor_delivery_zone_type === 'polygon') return (p.vendor_delivery_zone_polygon?.length || 0) > 0;
      return (p.vendor_delivery_radius || 0) > 0;
    }
    case 'payments': {
      const pm = ctx.vendorProfile?.vendor_payment_methods || {};
      return !!(pm.square?.enabled || pm.cash_on_delivery?.enabled || pm.card_on_delivery?.enabled || pm.bank_transfer?.enabled);
    }
    case 'design': {
      const dc = ctx.vendorProfile?.design_config || {};
      return !!(dc.primary_color || dc.layout_variant || dc.theme || dc.font_family || dc.header_layout);
    }
    case 'share':
      return !!ctx.linkShared;
    default:
      return false;
  }
}