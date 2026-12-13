import React, { useState, useEffect } from 'react';
import DrillInHome from './DrillInHome';
import DrillInMenuScreen from './DrillInMenuScreen';
import DrillInCategoryScreen from './DrillInCategoryScreen';
import CustomerMenuFooterNav from '@/components/webmenu/CustomerMenuFooterNav';
import { PATTERN_BACKGROUNDS } from '@/lib/menuUtils';

// Quick-serve "Drill-In" layout variant — three screens instead of one:
//   1. HOME     — promotional landing (hero + offers/featured/new cards)
//   2. MENU      — categories only (vertical list, no items)
//   3. CATEGORY — the items of one category, vendor's item card style
//
// Each screen is a real browser-history entry (pushState + popstate), so the
// OS/browser back button walks Category → Menu → Home, and a category is
// deep-linkable / QR-shareable via ?view=category&cat=<id> on the existing
// /AppMenu route (no new routes — PWA manifest, QR codes and custom domains
// all keep working). In Design Studio preview mode (previewMode) history is
// bypassed so the builder URL never changes.
//
// Cart, checkout, pricing and order creation are entirely the parent's
// (CustomerMenu) — untouched. The footer nav stays visible on all screens.

const buildUrl = (view, categoryId) => {
  const p = new URLSearchParams(window.location.search);
  if (view === 'home') { p.delete('view'); p.delete('cat'); }
  else if (view === 'menu') { p.set('view', 'menu'); p.delete('cat'); }
  else { p.set('view', 'category'); p.set('cat', categoryId || ''); }
  const qs = p.toString();
  return `${window.location.pathname}${qs ? `?${qs}` : ''}`;
};

const readUrlView = (categories) => {
  try {
    const p = new URLSearchParams(window.location.search);
    const v = p.get('view');
    const cat = p.get('cat');
    if (v === 'menu') return { view: 'menu', categoryId: null };
    if (v === 'category' && cat && (categories || []).some(c => c.id === cat)) {
      return { view: 'category', categoryId: cat };
    }
  } catch (e) { /* fall through */ }
  return { view: 'home', categoryId: null };
};

export default function DrillInMenuLayout({
  profile, categories = [], menuItems = [], design, currency,
  isStoreOpen, nextOpenTime, tableId, vendorId, vertical,
  orderTypes, activeOrderType, onOrderTypeChange, tabsStyle, scheduleEnabled,
  cart, onOpenCheckout, onOpenItem, popularItems = [], previewMode,
  orderingDisabled = false, outsideDeliveryArea = false, user,
}) {
  const [screen, setScreen] = useState(() => (previewMode ? { view: 'home', categoryId: null } : readUrlView(categories)));

  const go = (view, categoryId = null) => {
    setScreen({ view, categoryId });
    window.scrollTo({ top: 0 });
    if (!previewMode) {
      try {
        window.history.pushState({ view, categoryId }, '', buildUrl(view, categoryId));
      } catch (e) { /* history unavailable (e.g. sandboxed frame) */ }
    }
  };

  useEffect(() => {
    if (previewMode) return undefined;
    try {
      // Seed the stack so the browser Back button walks Menu → Home instead of
      // leaving the site, including on deep-linked category URLs.
      window.history.replaceState({ view: 'home', categoryId: null }, '', buildUrl('home', null));
      if (screen.view !== 'home') {
        window.history.pushState({ view: 'menu', categoryId: null }, '', buildUrl('menu', null));
      }
      if (screen.view === 'category') {
        window.history.pushState({ view: 'category', categoryId: screen.categoryId }, '', buildUrl('category', screen.categoryId));
      }
    } catch (e) { /* history unavailable */ }

    const onPop = (e) => {
      const s = e.state;
      if (s && (s.view === 'home' || s.view === 'menu' || s.view === 'category')) {
        setScreen({ view: s.view, categoryId: s.categoryId || null });
      } else {
        setScreen({ view: 'home', categoryId: null });
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const category = categories.find(c => c.id === screen.categoryId);
  // A deep link whose category no longer exists falls back to the menu screen.
  const view = screen.view === 'category' && !category ? 'menu' : screen.view;
  const catItems = view === 'category' ? menuItems.filter(i => i.category_id === screen.categoryId) : [];

  return (
    <div
      className="min-h-screen"
      style={{
        backgroundColor: 'var(--of-color-bg)',
        backgroundImage: design.custom_background_enabled === true
          ? (design.custom_background_url
              ? `url(${design.custom_background_url})`
              : (design.custom_background_pattern && PATTERN_BACKGROUNDS[design.custom_background_pattern])
                ? PATTERN_BACKGROUNDS[design.custom_background_pattern]
                : 'none')
          : 'none',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        fontFamily: 'var(--of-font-family)',
      }}
    >
      {view === 'home' && (
        <DrillInHome
          profile={profile}
          design={design}
          menuItems={menuItems}
          currency={currency}
          isStoreOpen={isStoreOpen}
          onStartOrder={() => go('menu')}
          onOpenItem={onOpenItem}
          onOpenCategory={(id) => go('category', id)}
          popularItems={popularItems}
          vendorId={vendorId}
          previewMode={previewMode}
          orderingDisabled={orderingDisabled}
          outsideDeliveryArea={outsideDeliveryArea}
          user={user}
        />
      )}

      {view === 'menu' && (
        <DrillInMenuScreen
          profile={profile}
          design={design}
          categories={categories}
          isStoreOpen={isStoreOpen}
          nextOpenTime={nextOpenTime}
          tableId={tableId}
          orderTypes={orderTypes}
          activeOrderType={activeOrderType}
          onOrderTypeChange={onOrderTypeChange}
          tabsStyle={tabsStyle}
          scheduleEnabled={scheduleEnabled}
          orderingDisabled={orderingDisabled}
          outsideDeliveryArea={outsideDeliveryArea}
          onOpenCategory={(id) => go('category', id)}
        />
      )}

      {view === 'category' && (
        <DrillInCategoryScreen
          category={category}
          items={catItems}
          design={design}
          currency={currency}
          vendorId={vendorId}
          vendorName={profile?.vendor_store_name}
          isStoreOpen={isStoreOpen}
          orderingDisabled={orderingDisabled}
          onBack={() => go('menu')}
          onOpenItem={onOpenItem}
          vertical={vertical}
        />
      )}

      {/* Footer clearance so fixed nav never covers content */}
      <div className="h-28" />

      {design.layout_mobile_nav_style !== 'none' && (
        <CustomerMenuFooterNav
          design={design}
          profile={profile}
          vendorId={vendorId}
          cart={cart}
          isStoreOpen={isStoreOpen}
          onShowCheckout={onOpenCheckout}
          onDestination={(d) => {
            if (d.type === 'menu') go('menu');
            else if (d.type === 'category') go('category', d.value);
            else if (d.type === 'product') {
              const it = menuItems.find((m) => m.id === d.value);
              if (it) onOpenItem?.(it);
            }
          }}
        />
      )}
    </div>
  );
}