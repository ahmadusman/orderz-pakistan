import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { buildBrandTokens } from '@/lib/classicDesignTheme';
import useSavedSet from '@/hooks/useSavedSet';
import useCustomerLocation from '@/hooks/useCustomerLocation';
import useVendorBanners from '@/hooks/useVendorBanners';
import useVendorDeals from '@/hooks/useVendorDeals';
import { buildDealCards } from '@/lib/specialOffers';
import { resolveHeaderMedia } from '@/lib/headerVideo';
import ClassicDesign1CategoryTiles from './ClassicDesign1CategoryTiles';
import ClassicDesign1DirectionsDialog from './ClassicDesign1DirectionsDialog';
import ClassicDesign1LocationDialog from './ClassicDesign1LocationDialog';
import ClassicBottomNav from './ClassicBottomNav';
import ClassicDesign1Deals from './ClassicDesign1Deals';
import ClassicDesign1WelcomeStrip from './ClassicDesign1WelcomeStrip';
import ClassicDesign1Banners from './ClassicDesign1Banners';
import ClassicDesign2TopCard from './ClassicDesign2TopCard';
import ClassicDesign2Popular from './ClassicDesign2Popular';
import ClassicDesign2ItemRow from './ClassicDesign2ItemRow';
import { D2_HEADER_COLOR } from './classicDesign2Parts';
import useStatusBarTheme from '@/hooks/useStatusBarTheme';
import OrderTypeSelector from '@/components/menu/OrderTypeSelector';

// Classic Design 2 — the photo-forward home of the CLASSIC layout template on
// the mobile / customer-app surface.
//
// Top to bottom: the dark AI-video card (location, promo copy, search, map),
// the category photo tiles, Deals & Offers, the banner band, "Popular" cards,
// then the category sections — with
// Design 1's raised-centre-cart bottom nav. Everything brand-coloured reads
// --brand / --brand-2 / --on-brand, so changing the vendor's primary colour
// reskins it; the top card stays dark on purpose so its text reads over any
// clip or photo.
//
// The customer's location is the SAME shared store the Design 1 header and the
// directions pop-up read, so the address and the map pin can never drift.
// Cart, pricing and order creation are the classic ones — this file only
// changes how the menu is presented.

const ANCHOR_OFFSET = 96;

export default function ClassicDesign2Menu({
  profile, categories = [], menuItems = [], design = {}, currency = 'USD',
  isStoreOpen = true, featuredItems = [], offerItems = [],
  cart = [], customerAddress = '', vendorId, user,
  onAddItem, onOpenItem, onShowCheckout, orderingDisabled = false,
}) {
  const navigate = useNavigate();
  const tokens = useMemo(() => buildBrandTokens(design?.primary_color), [design?.primary_color]);

  // The browser's own top chrome follows this design's dark header, so the
  // address bar / status bar is dark (with white icons) instead of white.
  useStatusBarTheme(D2_HEADER_COLOR);

  // iOS standalone with black-translucent runs the webview UNDER the status bar,
  // so the document's own top edge is what the clock and battery sit on. The dark
  // card is the document's first element (no wrapper, no margin above it), and the
  // root/body take the same dark as well, so nothing white can ever show through
  // the inset — not while the page settles, and not while it rubber-bands.
  useEffect(() => {
    const root = document.documentElement;
    const { body } = document;
    const previousRoot = root.style.backgroundColor;
    const previousBody = body.style.backgroundColor;
    root.style.backgroundColor = D2_HEADER_COLOR;
    body.style.backgroundColor = D2_HEADER_COLOR;
    return () => {
      root.style.backgroundColor = previousRoot;
      body.style.backgroundColor = previousBody;
    };
  }, []);

  const [query, setQuery] = useState('');
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const searchRef = useRef(null);
  const categoriesRef = useRef(null);

  const [savedDishes, toggleSavedDish] = useSavedSet(`of_saved_dishes_${vendorId || 'store'}`);

  const storeName = profile?.vendor_store_name || 'Restaurant';
  const storeId = profile?.vendor_id || vendorId;
  const cartCount = cart.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);


  // ONE source for the customer's location, shared with Design 1 and the
  // directions pop-up. Never the restaurant's address.
  const customerLocation = useCustomerLocation({ seedAddress: customerAddress, auto: true });
  const address = customerLocation.address;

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

  const isBrowsing = !query.trim();

  // The card's background is the vendor's OWN header clip (Design Studio →
  // Header → Video Header), NOT a banner video: the banner
  // carousel below Deals & Offers is its own product-linked system. Order is
  // fixed — header video → the vendor's hero/banner image → the brand gradient —
  // and lives in @/lib/headerVideo so any Classic design with a hero/header
  // (Design 3, …) reads the same header_video_url / header_video_poster.
  const vendorBanners = useVendorBanners(storeId);
  const bannerList = Array.isArray(vendorBanners) ? vendorBanners : [];
  const heroImage = profile?.vendor_header_bg_image
    || bannerList.find((b) => b?.image_url)?.image_url
    || '';
  const media = useMemo(
    () => resolveHeaderMedia(design, heroImage),
    [design?.header_video_enabled, design?.header_video_url, design?.header_video_poster, heroImage],
  );

  // The vendor's own Deals list feeds the Deals & Offers band below. Design 2
  // no longer lifts the first offer into the top card: that slot belongs to the
  // vendor's welcome strip, and a "today's special" is a deal, not a welcome.
  const vendorDeals = useVendorDeals(storeId);

  // Deals & Offers band — the exact same source and component as Design 1
  // (discounted dishes + the vendor's own Deals list, images over the curve).
  const deals = design?.show_special_offers === false
    ? []
    : buildDealCards(offerItems, vendorDeals, menuItems, 8);

  // Banners band — the vendor's own Banner records, same cards and orientation
  // setting as Design 1. Each banner can link to a product, so a tap opens it.
  const bannerCards = useMemo(() => {
    const byId = new Map(menuItems.map((item) => [item.id, item]));
    return (Array.isArray(vendorBanners) ? vendorBanners : [])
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
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`c2-cat-${categoryId}`);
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
        maxWidth: 480,
        margin: '0 auto',
        fontFamily: "'Plus Jakarta Sans', var(--of-font-body, system-ui), sans-serif",
        paddingBottom: 96,
      }}
    >
      {/* The dark card is the very first thing in the document (no element and no
          margin above it — not even the scoped <style> block, which sits below it),
          so it — not a white wrapper — is what paints behind the status bar on iOS
          standalone. */}
      <ClassicDesign2TopCard
        storeName={storeName}
        logo={profile?.vendor_logo_url || ''}
        address={address}
        locating={customerLocation.locating}
        video={media.video}
        poster={media.poster}
        image={media.image}
        query={query}
        onQueryChange={setQuery}
        searchRef={searchRef}
        onOpenLocation={() => setLocationOpen(true)}
        onOpenDirections={() => setDirectionsOpen(true)}
        onOpenNotifications={() => navigate(`/CustomerOrderHistory?vendor=${storeId || ''}`)}
        welcome={isBrowsing ? <ClassicDesign1WelcomeStrip design={design} ink="#fff" user={user} vendorId={storeId} /> : null}
      />

      <style>{`
        .c1-noscroll::-webkit-scrollbar { display: none; }
        .c1-noscroll { -ms-overflow-style: none; scrollbar-width: none; }
        .c2-section { scroll-margin-top: ${ANCHOR_OFFSET}px; }
      `}</style>

      <div style={{ paddingBottom: 96 }}>
        {!isStoreOpen && (
          <div
            className="flex items-center gap-2"
            style={{ margin: '14px 16px 0', padding: '8px 10px', borderRadius: 12, background: '#fff7ed', color: '#9a3412', fontSize: 11.5, fontWeight: 600 }}
          >
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            Store is closed — browse the menu, ordering reopens during opening hours.
          </div>
        )}

        {/* Pickup / Delivery / Schedule — the same shared selection the cart uses.
            Hidden on an unclaimed listing, where ordering is unavailable. */}
        {!orderingDisabled && (
          <div style={{ padding: '14px 16px 0' }}>
            <OrderTypeSelector
              orderTypes={profile?.vendor_order_types}
              scheduleEnabled={profile?.scheduled_orders_enabled !== false}
              size="md"
            />
          </div>
        )}

        {isBrowsing && visibleCategories.length > 0 && (
          <div ref={categoriesRef} style={{ marginTop: 16 }}>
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

        {isBrowsing && bannerCards.length > 0 && (
          <ClassicDesign1Banners
            orientation={design?.banner_orientation === 'vertical' ? 'vertical' : 'horizontal'}
            cards={bannerCards}
            onOpen={onOpenItem}
            storeName={storeName}
          />
        )}

        {isBrowsing && popular.length > 0 && (
          <ClassicDesign2Popular
            title={design?.featured_title || 'Popular'}
            items={popular.slice(0, 8)}
            currency={currency}
            onOpen={onOpenItem}
            savedIds={savedDishes}
            onToggleSave={toggleSavedDish}
          />
        )}

        <div style={{ padding: '0 16px' }}>
          {sections.map(({ cat, items }) => (
            <section key={cat.id} id={`c2-cat-${cat.id}`} className="c2-section" style={{ paddingTop: 14 }}>
              <div className="flex items-center gap-2" style={{ marginBottom: 2 }}>
                <span style={{ width: 3, height: 15, borderRadius: 2, backgroundColor: 'var(--brand)' }} />
                <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--c1-ink)' }}>{cat.name}</h2>
              </div>
              {cat.description && (
                <p style={{ fontSize: 11, color: 'var(--c1-soft)', marginBottom: 4 }}>{cat.description}</p>
              )}
              <div>
                {items.map((item) => (
                  <ClassicDesign2ItemRow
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
                {query.trim() ? 'Try another search.' : 'This menu has no dishes available right now.'}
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