import React, { useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X, AlertCircle } from 'lucide-react';
import { buildBrandTokens } from '@/lib/classicDesignTheme';
import useSavedSet from '@/hooks/useSavedSet';
import useCustomerLocation from '@/hooks/useCustomerLocation';
import ClassicDesign1Header from './ClassicDesign1Header';
import ClassicDesign1DirectionsDialog from './ClassicDesign1DirectionsDialog';
import ClassicDesign1LocationDialog from './ClassicDesign1LocationDialog';
import ClassicDesign1CategoryTiles from './ClassicDesign1CategoryTiles';
import ClassicDesign1Deals from './ClassicDesign1Deals';
import ClassicDesign1Banners from './ClassicDesign1Banners';
import ClassicDesign1Popular from './ClassicDesign1Popular';
import ClassicDesign1ItemRow from './ClassicDesign1ItemRow';
import ClassicBottomNav from './ClassicBottomNav';
import { displayPrice, isDiscounted } from './classicDesignParts';
import { buildDealCards } from '@/lib/specialOffers';
import useVendorDeals from '@/hooks/useVendorDeals';
import useVendorBanners from '@/hooks/useVendorBanners';
import useStatusBarTheme from '@/hooks/useStatusBarTheme';
import OrderTypeSelector from '@/components/menu/OrderTypeSelector';

// Classic Design 1 — the app-style home for the CLASSIC layout template on the
// mobile / customer-app surface.
//
// 100% theme-driven: every brand surface reads --brand / --brand-2 / --on-brand
// from buildBrandTokens(), so changing the vendor's primary colour reskins the
// whole design and the layout never moves. All content comes from the vendor's
// own data (banners, categories, featured dishes, discounted dishes, menu) and
// each band hides itself when it has nothing to show.
//
// Cart, pricing and order creation are the classic ones — this file only
// changes how the menu is presented.

const CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'offers', label: 'Offers' },
  { id: 'halal', label: 'Halal' },
  { id: 'vege', label: 'Vegetarian' },
];

const STICKY_TOP = 56;   // height of the sticky search strip
const ANCHOR_OFFSET = 116; // search strip + chips when jumping to a category

export default function ClassicDesign1Menu({
  profile, categories = [], menuItems = [], design = {}, currency = 'USD',
  isStoreOpen = true, featuredItems = [], offerItems = [],
  cart = [], customerAddress = '', vendorId, user,
  onAddItem, onOpenItem, onShowCheckout, orderingDisabled = false,
}) {
  const tokens = useMemo(() => buildBrandTokens(design?.primary_color), [design?.primary_color]);

  // Design 1's top band is the brand-coloured header, so the browser chrome
  // takes the brand colour and keeps its icons legible against it.
  useStatusBarTheme(design?.primary_color || '#2E6BE6', { statusBarStyle: 'default' });

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sortByPrice, setSortByPrice] = useState(false);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const searchRef = useRef(null);

  const [savedStores, toggleSavedStore] = useSavedSet('of_saved_stores');
  const [savedDishes, toggleSavedDish] = useSavedSet(`of_saved_dishes_${vendorId || 'store'}`);

  const storeName = profile?.vendor_store_name || 'Restaurant';
  const storeId = profile?.vendor_id || vendorId;
  const isSavedStore = !!storeId && savedStores.includes(storeId);
  const cartCount = cart.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);

  // ONE source for the customer's location: the header's "Deliver to" line and
  // the directions pop-up's customer pin both read this hook, so they always
  // match. Seeded by the address typed at checkout, then by whatever the
  // customer sets (geolocated or searched) from the header.
  const customerLocation = useCustomerLocation({ seedAddress: customerAddress, auto: true });
  const address = customerLocation.address;

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.is_active !== false),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = menuItems.filter((item) => {
      if (q && !(item.name || '').toLowerCase().includes(q)
        && !(item.description || '').toLowerCase().includes(q)) return false;
      if (filter === 'offers' && !isDiscounted(item)) return false;
      if (filter === 'halal' && !item.is_halal) return false;
      if (filter === 'vege' && !item.is_vege) return false;
      return true;
    });
    if (sortByPrice) {
      rows = [...rows].sort((a, b) => displayPrice(a) - displayPrice(b));
    }
    return rows;
  }, [menuItems, query, filter, sortByPrice]);

  const isBrowsing = filter === 'all' && !query.trim();
  const hasFilters = filter !== 'all' || !!query.trim();

  // Deals come from BOTH offer sources through @/lib/specialOffers — the same
  // definition the web Special Offers block uses (discounted dishes) plus the
  // vendor's own Deals list (VendorDeal). Empty only when both are empty.
  const vendorDeals = useVendorDeals(storeId);
  const deals = design?.show_special_offers === false
    ? []
    : buildDealCards(offerItems, vendorDeals, menuItems, 8);

  // Banners are the vendor's own Banner records. Each carries an optional linked
  // product, so a tap opens that dish and an unlinked banner is display-only.
  const vendorBanners = useVendorBanners(storeId);
  const bannerCards = useMemo(() => {
    const byId = new Map(menuItems.map((item) => [item.id, item]));
    return vendorBanners
      .filter((b) => b?.image_url)
      .map((b) => ({
        id: b.id,
        image_url: b.image_url,
        media_type: b.media_type === 'video' ? 'video' : 'image',
        video_url: b.video_url || '',
        poster_url: b.poster_url || '',
        greeting: b.greeting || '',
        headline: b.headline || '',
        text_color: b.text_color || '',
        item: b.product_id ? byId.get(b.product_id) || null : null,
      }));
  }, [vendorBanners, menuItems]);

  const popular = design?.show_featured === false ? [] : featuredItems;

  const jumpToCategory = (categoryId) => {
    setQuery('');
    setFilter('all');
    // Let the sections re-render with the filters cleared before scrolling.
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`c1-cat-${categoryId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const sections = visibleCategories
    .map((cat) => ({ cat, items: filtered.filter((i) => i.category_id === cat.id) }))
    .filter((s) => s.items.length > 0);

  return (
    <div
      style={{
        ...tokens.cssVars,
        backgroundColor: '#fff',
        color: 'var(--c1-ink)',
        minHeight: '100vh',
        // A phone-first design: on a tablet or desktop the menu stays a centred
        // app column instead of stretching its cards across the screen.
        maxWidth: 480,
        margin: '0 auto',
        fontFamily: "'Plus Jakarta Sans', var(--of-font-body, system-ui), sans-serif",
        paddingBottom: 96,
      }}
    >
      <style>{`
        .c1-noscroll::-webkit-scrollbar { display: none; }
        .c1-noscroll { -ms-overflow-style: none; scrollbar-width: none; }
        .c1-chip { white-space: nowrap; }
        .c1-section { scroll-margin-top: ${ANCHOR_OFFSET}px; }
      `}</style>

      <ClassicDesign1Header
        profile={profile}
        address={address}
        locating={customerLocation.locating}
        saved={isSavedStore}
        onToggleSaved={() => toggleSavedStore(storeId)}
        design={design}
        user={user}
        vendorId={storeId}
        onOpenDirections={() => setDirectionsOpen(true)}
        onOpenLocation={() => setLocationOpen(true)}
      />

      {/* Pickup / Delivery / Schedule — the same shared selection the cart uses.
          Hidden on an unclaimed listing, where ordering is unavailable. */}
      {!orderingDisabled && (
        <div style={{ padding: '10px 16px 0', backgroundColor: '#fff' }}>
          <OrderTypeSelector
            orderTypes={profile?.vendor_order_types}
            scheduleEnabled={profile?.scheduled_orders_enabled !== false}
          />
        </div>
      )}

      {/* Sticky search — pins to the top of the page on a brand strip. */}
      <div
        style={{
          position: 'sticky', top: 0, zIndex: 30,
          backgroundColor: 'var(--brand)',
          padding: '8px 16px 10px',
        }}
      >
        <div
          className="flex items-center gap-2"
          style={{
            backgroundColor: '#fff', borderRadius: 999, padding: '0 12px',
            height: 40, boxShadow: '0 2px 10px rgba(0,0,0,0.10)',
          }}
        >
          <Search size={16} style={{ color: 'var(--c1-soft)', flexShrink: 0 }} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${storeName} menu…`}
            style={{
              flex: 1, minWidth: 0, border: 'none', outline: 'none',
              background: 'transparent', fontSize: 13, color: 'var(--c1-ink)',
            }}
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search" style={{ border: 'none', background: 'none', padding: 0, color: 'var(--c1-soft)' }}>
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* White sheet */}
      <div
        style={{
          position: 'relative', zIndex: 20, marginTop: -8,
          backgroundColor: '#fff',
          borderTopLeftRadius: 18, borderTopRightRadius: 18,
          paddingTop: 10, paddingBottom: 96,
        }}
      >
        {!isStoreOpen && (
          <div
            className="flex items-center gap-2"
            style={{ margin: '2px 16px 0', padding: '8px 10px', borderRadius: 12, background: '#fff7ed', color: '#9a3412', fontSize: 11.5, fontWeight: 600 }}
          >
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            Store is closed — browse the menu, ordering reopens during opening hours.
          </div>
        )}

        {visibleCategories.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <ClassicDesign1CategoryTiles categories={visibleCategories} onSelect={jumpToCategory} />
          </div>
        )}

        {isBrowsing && deals.length > 0 && (
          <ClassicDesign1Deals
            title={design?.special_offers_title || 'Deals & Offers'}
            cards={deals}
            onOpen={onOpenItem}
          />
        )}

        {/* Banners sit BELOW Deals & Offers (the header no longer carries them)
            and hide themselves when the vendor has none. */}
        {isBrowsing && bannerCards.length > 0 && (
          <ClassicDesign1Banners
            orientation={design?.banner_orientation === 'vertical' ? 'vertical' : 'horizontal'}
            cards={bannerCards}
            onOpen={onOpenItem}
            storeName={storeName}
          />
        )}

        {isBrowsing && popular.length > 0 && (
          <ClassicDesign1Popular
            title={design?.featured_title || 'Popular'}
            items={popular.slice(0, 8)}
            currency={currency}
            design={design}
            onOpen={onOpenItem}
            onAdd={onAddItem}
            disabled={orderingDisabled}
            savedIds={savedDishes}
            onToggleSave={toggleSavedDish}
          />
        )}

        {/* Sticky filter chips — pin directly under the search strip. */}
        <div
          style={{
            position: 'sticky', top: STICKY_TOP, zIndex: 25,
            backgroundColor: '#fff', padding: '10px 0 8px',
            borderBottom: '1px solid #f1f2f4',
          }}
        >
          <div
            className="c1-noscroll flex items-center gap-2"
            style={{ overflowX: 'auto', padding: '0 16px' }}
          >
            <button
              type="button"
              onClick={() => setSortByPrice((v) => !v)}
              className="c1-chip flex items-center gap-1"
              aria-pressed={sortByPrice}
              style={chipStyle(sortByPrice)}
            >
              <SlidersHorizontal size={12} />
              {sortByPrice ? 'Price ↑' : 'Sort'}
            </button>
            {CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                aria-pressed={filter === chip.id}
                className="c1-chip"
                style={chipStyle(filter === chip.id)}
              >
                {chip.label}
              </button>
            ))}
            {visibleCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => jumpToCategory(cat.id)}
                className="c1-chip"
                style={chipStyle(false)}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div style={{ padding: '0 16px' }}>
          {sections.map(({ cat, items }) => (
            <section key={cat.id} id={`c1-cat-${cat.id}`} className="c1-section" style={{ paddingTop: 12 }}>
              <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--c1-ink)', marginBottom: 2 }}>
                {cat.name}
              </h2>
              {cat.description && (
                <p style={{ fontSize: 11, color: 'var(--c1-soft)', marginBottom: 4 }}>{cat.description}</p>
              )}
              <div>
                {items.map((item) => (
                  <ClassicDesign1ItemRow
                    key={item.id}
                    item={item}
                    currency={currency}
                    design={design}
                    onOpen={onOpenItem}
                    onAdd={onAddItem}
                    disabled={orderingDisabled}
                  />
                ))}
              </div>
            </section>
          ))}

          {sections.length === 0 && (
            <div style={{ padding: '44px 0', textAlign: 'center', color: 'var(--c1-soft)' }}>
              <p style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--c1-ink)' }}>Nothing matches</p>
              <p style={{ fontSize: 12, marginTop: 4 }}>
                {hasFilters ? 'Try another search or filter.' : 'This menu has no dishes available right now.'}
              </p>
            </div>
          )}
        </div>
      </div>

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

      <ClassicDesign1DirectionsDialog
        open={directionsOpen}
        onOpenChange={setDirectionsOpen}
        profile={profile}
        location={customerLocation}
        brandColor={design?.primary_color || '#2E6BE6'}
      />
    </div>
  );
}

function chipStyle(active) {
  return {
    flexShrink: 0,
    height: 30,
    padding: '0 12px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 700,
    border: active ? '1px solid var(--brand)' : '1px solid #e8eaed',
    backgroundColor: active ? 'var(--brand)' : '#fff',
    color: active ? 'var(--on-brand)' : 'var(--c1-soft)',
    display: 'inline-flex',
    alignItems: 'center',
  };
}