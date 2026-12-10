import React from 'react';
import { ArrowLeft } from 'lucide-react';
import MenuItemCard from '@/components/menu/MenuItemCard';
import { menuGridClassMobile } from '@/lib/menuGrid';

// Drill-In screen 3 — the items of one category. Back navigation to the menu,
// the category name as the heading, then items rendered with the vendor's
// chosen item card style (MenuItemCard + design tokens, exactly like classic).
export default function DrillInCategoryScreen({
  category, items = [], design, currency, vendorId, vendorName, isStoreOpen, onBack, onOpenItem, vertical,
  orderingDisabled = false,
}) {
  return (
    <div className="px-4 pt-4">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1 mb-2 text-sm font-semibold active:scale-95 transition"
        style={{ color: 'var(--of-color-primary)' }}
      >
        <ArrowLeft className="w-5 h-5" /> Menu
      </button>
      <h1
        className="font-extrabold mb-4"
        style={{ fontFamily: 'var(--of-font-display)', fontSize: 'calc(var(--of-text-base, 16px) * 1.6)', color: 'var(--of-color-text)' }}
      >
        {category?.name || 'Items'}
      </h1>

      {items.length === 0 ? (
        <p className="py-12 text-center text-sm" style={{ color: 'var(--of-color-text-muted)' }}>
          No items in this category yet.
        </p>
      ) : (
        <div className={`grid ${menuGridClassMobile(design.menu_columns)} gap-4`}>
          {items.map(item => (
            <MenuItemCard
              key={item.id}
              item={item}
              designConfig={design}
              currency={currency}
              onClick={() => onOpenItem(item)}
              vendorId={vendorId}
              vendorName={vendorName}
              isStoreClosed={!isStoreOpen}
              orderingDisabled={orderingDisabled}
              vertical={vertical}
            />
          ))}
        </div>
      )}
    </div>
  );
}