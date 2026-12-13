import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import ShowcaseHero from '@/components/showcase/ShowcaseHero';
import ShowcaseCategoryTiles from '@/components/showcase/ShowcaseCategoryTiles';
import ShowcaseProductCard from '@/components/showcase/ShowcaseProductCard';
import ShowcaseBannerStrip from '@/components/showcase/ShowcaseBannerStrip';
import ShowcaseCartBar from '@/components/showcase/ShowcaseCartBar';
import ShowcaseDeliveryMap from '@/components/showcase/ShowcaseDeliveryMap';

// Showcase: the full-width storefront WEB layout. Promo bar → hero → category
// photo tiles → sticky search + category pills → category product sections in a
// 4-up grid, with promo banners after every two sections and an optional
// decorative page background. Cart and checkout stay the classic ones (the
// parent renders the dialogs), so pricing and ordering are untouched.
export default function ShowcaseMenu({
  profile,
  categories = [],
  menuItems = [],
  design = {},
  currency = 'USD',
  isStoreOpen = true,
  hoursText = '',
  cart = [],
  deliveryZones = [],
  onOpenItem,
  onOpenCheckout,
  previewMode = false,
  user,
}) {
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState('all');

  const primary = design.primary_color || '#111827';
  const bgImage = design.showcase_bg_image || '';
  const banners = (design.showcase_banners || []).filter((b) => b && b.image_url);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (menuItems || []).filter((item) => {
      if (item.is_available === false) return false;
      if (activeCat !== 'all' && item.category_id !== activeCat) return false;
      if (!q) return true;
      return (item.name || '').toLowerCase().includes(q)
        || (item.description || '').toLowerCase().includes(q);
    });
  }, [menuItems, query, activeCat]);

  const sections = useMemo(() => {
    const known = new Set(categories.map((c) => c.id));
    const list = categories
      .map((cat) => ({ id: cat.id, name: cat.name, items: visibleItems.filter((i) => i.category_id === cat.id) }))
      .filter((s) => s.items.length);
    const loose = visibleItems.filter((i) => !known.has(i.category_id));
    if (loose.length) list.push({ id: 'other', name: 'More to explore', items: loose });
    return list;
  }, [categories, visibleItems]);

  const cartCount = cart.reduce((sum, line) => sum + (line.quantity || 0), 0);
  const cartTotal = cart.reduce((sum, line) => sum + (line.total || 0), 0);

  const scrollToCategory = (id) => {
    setActiveCat('all');
    const el = document.getElementById(`showcase-cat-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      className={`relative ${previewMode ? 'min-h-full' : 'min-h-screen pb-24'}`}
      style={{ backgroundColor: design.background_color || '#FFFFFF', fontFamily: design.font_family || undefined }}
    >
      {bgImage ? (
        <>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${bgImage})` }}
          />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-white/85" />
        </>
      ) : null}

      <div className="relative">
        <ShowcaseHero profile={profile} design={design} isStoreOpen={isStoreOpen} hoursText={hoursText} user={user} />

        <ShowcaseDeliveryMap profile={profile} zones={deliveryZones} />

        <ShowcaseCategoryTiles categories={categories} primary={primary} onSelect={scrollToCategory} />

        {/* Sticky search + category pills */}
        <div className="sticky top-0 z-30 mt-6 bg-white/95 backdrop-blur border-y border-gray-200">
          <div className="max-w-6xl mx-auto px-6 py-3 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search the menu"
                className="w-full rounded-full border border-gray-300 pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {[{ id: 'all', name: 'All' }, ...categories].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCat(cat.id)}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium border transition ${
                    activeCat === cat.id
                      ? 'text-white border-transparent'
                      : 'text-gray-700 border-gray-300 hover:border-gray-400'
                  }`}
                  style={activeCat === cat.id ? { backgroundColor: primary } : undefined}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        <main className="max-w-6xl mx-auto px-6 pt-8 pb-16 space-y-12">
          {sections.length === 0 ? (
            <p className="text-center text-gray-500 py-16">No dishes match that search.</p>
          ) : null}

          {sections.map((section, index) => {
            const banner = banners.length && index % 2 === 1
              ? banners[Math.floor(index / 2) % banners.length]
              : null;
            return (
              <React.Fragment key={section.id}>
                <section id={`showcase-cat-${section.id}`} className="scroll-mt-40">
                  <div className="flex items-end justify-between gap-4 mb-4">
                    <h2 className="text-xl sm:text-2xl font-bold text-gray-900">{section.name}</h2>
                    <span className="text-sm text-gray-500">{section.items.length} items</span>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
                    {section.items.map((item) => (
                      <ShowcaseProductCard
                        key={item.id}
                        item={item}
                        currency={currency}
                        primary={primary}
                        showDescription={design.show_item_description !== false}
                        onOpen={onOpenItem}
                      />
                    ))}
                  </div>
                </section>
                {banner ? <ShowcaseBannerStrip banner={banner} /> : null}
              </React.Fragment>
            );
          })}
        </main>

        <footer className="border-t border-gray-200 bg-white/80">
          <div className="max-w-6xl mx-auto px-6 py-8 text-sm text-gray-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span>
              {profile?.vendor_store_name}
              {hoursText ? ` · ${hoursText}` : ''}
            </span>
            <span>
              {profile?.vendor_location?.address || ''}
              {profile?.vendor_phone ? ` · ${profile.vendor_phone}` : ''}
            </span>
          </div>
        </footer>
      </div>

      <ShowcaseCartBar
        count={cartCount}
        total={cartTotal}
        currency={currency}
        primary={primary}
        onOpen={onOpenCheckout}
      />
    </div>
  );
}