import React from 'react';
import { AlertCircle } from 'lucide-react';
import MenuCategoryNav from '@/components/webmenu/MenuCategoryNav';
import OperatingWindowBadge from '@/components/webmenu/OperatingWindowBadge';
import OrderTypeTabs from '@/components/webmenu/variants/OrderTypeTabs';
import DeliveryAreaNotice from '@/components/menu/DeliveryAreaNotice';

// Drill-In screen 2 — categories only, no items. Store name, the operating
// window badge and the order-type selector at the top, then a vertical list of
// categories (thumbnail / bold name / chevron). Tapping a row drills in.
export default function DrillInMenuScreen({
  profile, design, categories = [], isStoreOpen, nextOpenTime, tableId,
  orderTypes, activeOrderType, onOrderTypeChange, tabsStyle, scheduleEnabled, onOpenCategory,
  orderingDisabled = false, outsideDeliveryArea = false,
}) {
  const storeName = profile?.vendor_store_name || 'Restaurant';
  // The drill-in flow always shows the order-type selector here; fall back to
  // pills when the vendor's token says 'hidden' (the classic default).
  const tabs = tabsStyle && tabsStyle !== 'hidden' ? tabsStyle : 'pills';

  return (
    <div className="px-4 pt-5">
      <h1
        className="font-extrabold"
        style={{ fontFamily: 'var(--of-font-display)', fontSize: 'calc(var(--of-text-base, 16px) * 1.7)', color: 'var(--of-color-text)' }}
      >
        {storeName}
      </h1>
      {design.show_operating_hours !== false && (
        <div className="mt-1.5">
          <OperatingWindowBadge profile={profile} />
        </div>
      )}

      {/* Order type is only offered where ordering is actually possible. */}
      {!orderingDisabled && (
        <div className="mt-4">
          <OrderTypeTabs
            style={tabs}
            orderTypes={orderTypes}
            includeDineIn={!!tableId}
            activeType={activeOrderType}
            onSelect={onOrderTypeChange}
            scheduleEnabled={scheduleEnabled}
          />
        </div>
      )}

      {outsideDeliveryArea && !orderingDisabled && (
        <DeliveryAreaNotice className="mt-3" />
      )}

      {!isStoreOpen && (
        <div className="mt-4 rounded-xl p-3 flex items-start gap-2" style={{ background: '#FFFBEB', border: '2px solid #FCD34D' }}>
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-500" />
          <p className="text-sm text-amber-900">
            Store is closed — you can browse the menu and order when we open{nextOpenTime ? ` (${nextOpenTime})` : ''}.
          </p>
        </div>
      )}

      <div
        className="mt-5 overflow-hidden"
        style={{ background: 'var(--of-color-card)', borderRadius: 'var(--of-radius-card)', boxShadow: 'var(--of-shadow-card)' }}
      >
        {categories.length === 0 ? (
          <p className="py-10 text-center text-sm" style={{ color: 'var(--of-color-text-muted)' }}>No categories yet.</p>
        ) : (
          <MenuCategoryNav variant="list_rows" categories={categories} selectedCategory={null} onSelect={onOpenCategory} />
        )}
      </div>
    </div>
  );
}