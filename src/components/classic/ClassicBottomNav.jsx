import React from 'react';
import CustomerMenuFooterNav from '@/components/webmenu/CustomerMenuFooterNav';

// ONE bottom bar for the whole Classic family — Design 1, Design 2 and the
// eight shell bodies. It is the same CustomerMenuFooterNav the app's other
// surfaces render, so the Classic bar reads design_config.footer_menu_items
// and honours every Design Studio footer change (order, icons, Profile item,
// bar style) instead of a hardcoded tab list.
//
// The vendor's "none" mobile-nav choice hides the bar, exactly as on the
// original classic menu and on Foodgo / Drill-In.
export default function ClassicBottomNav({
  design, profile, vendorId, cart = [], isStoreOpen = true,
  menuItems = [], onShowCheckout, onOpenItem,
}) {
  if (design?.layout_mobile_nav_style === 'none') return null;

  return (
    <CustomerMenuFooterNav
      design={design}
      profile={profile}
      vendorId={vendorId || profile?.vendor_id}
      cart={cart}
      isStoreOpen={isStoreOpen}
      onShowCheckout={onShowCheckout}
      onOpenProduct={(id) => {
        const item = menuItems.find((m) => m.id === id);
        if (item) onOpenItem?.(item);
      }}
    />
  );
}