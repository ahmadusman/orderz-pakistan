import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, AlertCircle } from 'lucide-react';
import { buildBrandTokens } from '@/lib/classicDesignTheme';
import useCustomerLocation from '@/hooks/useCustomerLocation';
import useStatusBarTheme from '@/hooks/useStatusBarTheme';
import { useActiveDeliveryZones } from '@/hooks/useActiveDeliveryZones';
import ClassicBottomNav from './ClassicBottomNav';
import ClassicDesign1LocationDialog from './ClassicDesign1LocationDialog';
import ClassicShellAppBar from './shell/ClassicShellAppBar';
import ClassicShellMedia from './shell/ClassicShellMedia';
import ClassicShellOrderTypes from './shell/ClassicShellOrderTypes';
import ClassicShellLocationBlock from './shell/ClassicShellLocationBlock';
import { EmptyMenu } from './shell/classicBodyParts';
import CustomerWelcomeLine from '@/components/menu/CustomerWelcomeLine';

// ONE shared shell for the Shell-based Classic designs (spotlight, compact,
// gallery, rail, magazine, stories, menucard, carousel).
//
// It renders the common chrome ONCE — app bar + location pill, header media,
// Delivery/Pickup/Advance, search, the delivery-zone map, the bottom tab bar,
// the cart and the checkout hand-off — and hands the menu data to the design's
// own body through renderBody(ctx). A body only decides how categories and
// dishes are laid out; it inherits the header image/video, the location map,
// the order types and the banners for free.
//
// Everything brand-coloured reads the shared --brand / --brand-2 / --on-brand
// tokens, so the vendor's primary colour reskins all eight designs at once.
export default function ClassicDesignShell({
  profile, categories = [], menuItems = [], design = {}, currency = 'USD',
  isStoreOpen = true, featuredItems = [], offerItems = [], cart = [],
  customerAddress = '', vendorId, orderForm = {}, setOrderForm,
  onAddItem, onOpenItem, onShowCheckout, renderBody, children,
  // An unclaimed listing can be browsed but never ordered from: every add
  // button in the design bodies renders disabled (same path as a closed store).
  orderingDisabled = false,
  // The signed-in customer (already resolved by CustomerMenu) — never fetched
  // again here.
  user,
}) {
  const navigate = useNavigate();
  const tokens = useMemo(() => buildBrandTokens(design?.primary_color), [design?.primary_color]);
  useStatusBarTheme(design?.primary_color || '#2E6BE6', { statusBarStyle: 'default' });

  const storeName = profile?.vendor_store_name || 'Restaurant';
  const storeId = profile?.vendor_id || vendorId;
  const cartCount = cart.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);

  const [query, setQuery] = useState('');
  const [locationOpen, setLocationOpen] = useState(false);
  const searchRef = useRef(null);

  const customerLocation = useCustomerLocation({ seedAddress: customerAddress, auto: true });
  const { data: zones = [] } = useActiveDeliveryZones(storeId);

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.is_active !== false),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter((item) => (item.name || '').toLowerCase().includes(q)
      || (item.description || '').toLowerCase().includes(q));
  }, [menuItems, query]);

  const sections = visibleCategories
    .map((cat) => ({ cat, items: filtered.filter((i) => i.category_id === cat.id) }))
    .filter((s) => s.items.length > 0);

  // Promo banners for the bodies: design.menu_banners when the vendor has set
  // that list, otherwise the existing Showcase banner field (same shape), so
  // vendors already using Showcase banners keep their promos.
  const bannerSource = Array.isArray(design?.menu_banners) && design.menu_banners.length
    ? design.menu_banners
    : design?.showcase_banners;
  const banners = Array.isArray(bannerSource)
    ? bannerSource.filter((b) => b?.image_url)
    : [];

  const ctx = {
    profile, design, currency, isStoreOpen, storeId, storeName, cart, cartCount,
    categories: visibleCategories, menuItems: filtered, sections, featuredItems, offerItems,
    banners, menuBanners: banners, query, hasFilters: !!query.trim(),
    onAddItem, onOpenItem, onShowCheckout,
    onAdd: (item) => onAddItem?.(item),
    onOpen: (item) => onOpenItem?.(item),
    disabled: !isStoreOpen || orderingDisabled,
  };

  return (
    <div
      style={{
        ...tokens.cssVars,
        backgroundColor: '#fff',
        color: 'var(--c1-ink)',
        minHeight: '100vh',
        maxWidth: 480,
        margin: '0 auto',
        fontFamily: "'Plus Jakarta Sans', var(--of-font-body, system-ui), sans-serif",
        paddingBottom: 96,
      }}
    >
      <style>{`.c1-noscroll::-webkit-scrollbar { display: none; } .c1-noscroll { -ms-overflow-style: none; scrollbar-width: none; }`}</style>

      <ClassicShellAppBar
        storeName={storeName}
        logoUrl={profile?.vendor_logo_url}
        address={customerLocation.address}
        locating={customerLocation.locating}
        cartCount={cartCount}
        onOpenLocation={() => setLocationOpen(true)}
        onShowCheckout={() => { if (cartCount > 0) onShowCheckout?.(); }}
        onOpenProfile={() => navigate(`/CustomerProfile?vendor=${storeId || ''}`)}
      />

      <ClassicShellMedia
        profile={profile}
        design={design}
        storeName={storeName}
        isStoreOpen={isStoreOpen}
      />

      {/* The signed-in customer's greeting, directly under the store name in
          the header media. Guests render nothing. */}
      {user && (
        <div style={{ padding: '8px 16px 0' }}>
          <CustomerWelcomeLine user={user} vendorId={storeId} style={{ color: 'var(--c1-ink)' }} />
        </div>
      )}

      {!orderingDisabled && (
        <div style={{ padding: '10px 16px 0' }}>
          <ClassicShellOrderTypes
            orderForm={orderForm}
            setOrderForm={setOrderForm}
            profile={profile}
          />
        </div>
      )}

      <div style={{ position: 'sticky', top: 0, zIndex: 30, backgroundColor: '#fff', padding: '10px 16px 8px' }}>
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 8, height: 38, padding: '0 12px',
            backgroundColor: 'var(--c1-chip)', borderRadius: 999,
          }}
        >
          <Search size={15} style={{ flexShrink: 0, color: 'var(--c1-soft)' }} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${storeName} menu…`}
            aria-label={`Search ${storeName} menu`}
            style={{
              flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent',
              fontSize: 13, color: 'var(--c1-ink)', fontFamily: 'inherit',
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              style={{ border: 'none', background: 'none', padding: 0, color: 'var(--c1-soft)' }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <ClassicShellLocationBlock
        profile={profile}
        zones={zones}
        customerLocation={customerLocation}
      />

      {!isStoreOpen && (
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 8, margin: '12px 16px 0', padding: '8px 10px',
            borderRadius: 12, background: '#fff7ed', color: '#9a3412', fontSize: 11.5, fontWeight: 600,
          }}
        >
          <AlertCircle size={15} style={{ flexShrink: 0 }} />
          Store is closed — browse the menu, ordering reopens during opening hours.
        </div>
      )}

      {sections.length === 0 && filtered.length === 0
        ? <EmptyMenu hasFilters={ctx.hasFilters} />
        : (renderBody ? renderBody(ctx) : children)}

      {/* The Classic family's ONE bottom bar — the configurable
          CustomerMenuFooterNav, identical to Foodgo / Drill-In / web. */}
      <ClassicBottomNav
        design={design}
        profile={profile}
        vendorId={storeId}
        cart={cart}
        isStoreOpen={isStoreOpen}
        menuItems={menuItems}
        onShowCheckout={onShowCheckout}
        onOpenItem={onOpenItem}
      />

      <ClassicDesign1LocationDialog
        open={locationOpen}
        onOpenChange={setLocationOpen}
        location={customerLocation}
        brandColor={design?.primary_color || '#2E6BE6'}
      />
    </div>
  );
}