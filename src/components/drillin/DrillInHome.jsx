import React, { useMemo } from 'react';
import { ChevronRight, UtensilsCrossed } from 'lucide-react';
import DrillInHomeCard from './DrillInHomeCard';
import OperatingWindowBadge from '@/components/webmenu/OperatingWindowBadge';
import DrillInRewardsBlock from './DrillInRewardsBlock';
import DrillInLocationRow from './DrillInLocationRow';
import WebBannerCarousel from '@/components/webmenu/WebBannerCarousel';
import { resolveDrillinHomeBlocks } from '@/lib/drillinHomeBlocks';
import CustomerWelcomeLine from '@/components/menu/CustomerWelcomeLine';

// Drill-In screen 1 — promotional landing (NOT the menu). The Hero card is
// always first; below it, the vendor arranges their home blocks in the Design
// Studio's Home Page section (drillin_home_blocks — one ordered
// { block, enabled } list). Blocks that pull live data (banners, offers,
// featured, popular, what's new, rewards, about) hide themselves when there
// is nothing to show, so the page never renders empty sections.
// webMode renders the same landing at web width above the classic WebMenu.
export default function DrillInHome({ profile, design, menuItems = [], currency, isStoreOpen, onStartOrder, onOpenItem, onOpenCategory, popularItems = [], webMode = false, vendorId, previewMode = false, orderingDisabled = false, outsideDeliveryArea = false, user }) {
  const storeName = profile?.vendor_store_name || 'Restaurant';
  // Hero card media: 'default' (header image / brand gradient), 'image'
  // (vendor's own background) or 'video' (uploaded or AI-generated).
  const heroMedia = design.drillin_hero_media || 'default';
  // In 'default' mode the vendor's regular header IS the header video when
  // one is enabled (Header → Video Header, incl. AI-generated) — the video
  // must show on the Drill-In home card too, not only on the classic header.
  const headerVideo = design.header_video_enabled && design.header_video_url;
  const customVideo = (heroMedia === 'video' && design.drillin_hero_video)
    || (heroMedia === 'default' && headerVideo);
  const customImage = heroMedia === 'image' && design.drillin_hero_image;
  const heroImage = customImage || (!customVideo && profile?.vendor_header_bg_image);
  const customOverlay = design.drillin_hero_overlay ?? 20;

  // Block data — same records and settings the classic menus already use.
  const offers = useMemo(() => menuItems.filter(i => i.has_discount && i.discount_value > 0).slice(0, 10), [menuItems]);
  const featured = useMemo(() => menuItems.filter(i => i.is_featured).slice(0, 10), [menuItems]);
  const whatsNew = useMemo(
    () => [...menuItems].sort((a, b) => new Date(b.created_date || 0) - new Date(a.created_date || 0)).slice(0, 10),
    [menuItems]
  );
  const activeBanners = useMemo(() => (profile?.vendor_banners || []).filter(b => b.is_active), [profile?.vendor_banners]);
  const blocks = resolveDrillinHomeBlocks(design);

  const Section = ({ title, items }) => {
    if (!items || items.length === 0) return null;
    return (
      <section className={webMode ? 'mt-8' : 'mt-6'}>
        <div className="flex items-center justify-between mb-3">
          <h2
            className="font-bold"
            style={{ fontFamily: 'var(--of-font-display)', fontSize: 'calc(var(--of-text-base, 16px) * 1.25)', color: 'var(--of-color-text)' }}
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onStartOrder}
            className="flex items-center gap-0.5 text-sm font-semibold"
            style={{ color: 'var(--of-color-primary)' }}
          >
            See menu <ChevronRight className="w-4 h-4" />
          </button>
          {/* (browse-only links stay live; ordering is blocked below) */}
        </div>
        <div className={webMode ? 'grid grid-cols-2 md:grid-cols-4 gap-4' : 'flex gap-3 overflow-x-auto no-scrollbar pb-1'}>
          {items.map(item => (
            <DrillInHomeCard key={item.id} item={item} currency={currency} onClick={() => onOpenItem(item)} webMode={webMode} />
          ))}
        </div>
      </section>
    );
  };

  // One renderer per block id. Each returns null when it has nothing to show.
  const renderers = {
    banners: () => {
      if (!activeBanners.length) return null;
      const stacked = (design.drillin_banner_display || 'carousel') === 'stacked';
      const interval = Number(design.carousel_interval) || 0;
      if (stacked) {
        return activeBanners.map(b => (
          <div key={b.id} className="mt-3">
            <WebBannerCarousel banners={[b]} menuItems={menuItems} storeOpen={isStoreOpen} carouselInterval={0} onItemClick={onOpenItem} onNavigateCategory={onOpenCategory} />
          </div>
        ));
      }
      return (
        <div className="mt-3">
          <WebBannerCarousel banners={activeBanners} menuItems={menuItems} storeOpen={isStoreOpen} carouselInterval={interval} onItemClick={onOpenItem} onNavigateCategory={onOpenCategory} />
        </div>
      );
    },
    menu_cta: () => (
      // Never disabled: this is the ONLY way into the menu screen, so an
      // unclaimed listing (ordering off) still browses the full menu here —
      // only the label changes. Ordering itself is blocked on the item cards.
      <button
        type="button"
        onClick={onStartOrder}
        className="mt-4 w-full flex items-center justify-between px-5 py-4 text-left active:scale-[0.99] transition"
        style={{
          borderRadius: 'var(--of-radius-card, 16px)',
          background: 'var(--of-color-primary)',
        }}
      >
        <span className="flex items-center gap-2 text-white font-extrabold text-lg">
          <UtensilsCrossed className="w-5 h-5" />
          {orderingDisabled ? 'View the menu' : 'Start an order'}
        </span>
        <ChevronRight className="w-6 h-6 text-white" />
      </button>
    ),
    offers: () => <Section title={design.special_offers_title || 'Offers'} items={offers} />,
    featured: () => <Section title={design.featured_title || 'Featured'} items={featured} />,
    popular: () => <Section title="Popular Items" items={popularItems} />,
    whats_new: () => <Section title="What's New" items={whatsNew} />,
    rewards: () => <div className="mt-3"><DrillInRewardsBlock vendorId={vendorId} previewMode={previewMode} /></div>,
    about: () => {
      const text = (design.drillin_about_text || '').trim();
      if (!text) return null;
      return (
        <div className="mt-4 px-4 py-4" style={{ borderRadius: 'var(--of-radius-card, 16px)', background: 'var(--of-color-card)' }}>
          <h2 className="font-bold mb-1" style={{ fontFamily: 'var(--of-font-display)', color: 'var(--of-color-text)' }}>About us</h2>
          <p className="text-sm whitespace-pre-line" style={{ color: 'var(--of-color-text-muted)' }}>{text}</p>
        </div>
      );
    },
    hours_location: () => (
      design.drillin_show_location_row !== false
        ? <DrillInLocationRow profile={profile} previewMode={previewMode} brandColor={design?.primary_color} outsideDeliveryArea={outsideDeliveryArea} />
        : null
    ),
  };

  return (
    <div className={webMode ? 'max-w-6xl mx-auto px-4 sm:px-6 py-6' : 'px-4 pt-4 pb-2'}>
      {/* Hero card — always first, not part of the reorderable block list */}
      <div
        className="relative w-full overflow-hidden"
        style={{
          height: webMode ? 360 : 300,
          borderRadius: 'var(--of-radius-card, 20px)',
          background: heroImage ? undefined : 'linear-gradient(135deg, var(--of-color-primary), var(--of-color-accent))',
        }}
      >
        {customVideo ? (
          <video
            key={customVideo}
            src={customVideo}
            autoPlay
            loop
            muted={design.header_video_muted !== false}
            playsInline
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : heroImage ? (
          <img src={heroImage} alt={storeName} className="absolute inset-0 w-full h-full object-cover" />
        ) : null}
        {(customVideo || customImage) && customOverlay > 0 && (
          <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${customOverlay / 100})` }} />
        )}
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.18) 55%, rgba(0,0,0,0.05) 100%)' }}
        />
        <div className="absolute inset-0 flex flex-col justify-end p-5">
          {/* Occasion greeting rendered as real type over the media — sharp,
              editable and localisable (AI assets never contain lettering). */}
          {design.drillin_hero_headline && (
            <p
              className="text-lg font-extrabold text-white drop-shadow mb-1"
              style={{ fontFamily: 'var(--of-font-display)' }}
            >
              {design.drillin_hero_headline}
            </p>
          )}
          {/* Greeting only — the rewards block below already shows the balance. */}
          <CustomerWelcomeLine
            user={user}
            vendorId={vendorId}
            showPoints={false}
            style={{ color: '#fff', marginBottom: 4, textShadow: '0 1px 4px rgba(0,0,0,0.4)' }}
          />
          <div className="flex items-end gap-3">
            {design.show_logo !== false && profile?.vendor_logo_url && (
              <img src={profile.vendor_logo_url} alt={storeName} className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-lg" />
            )}
            {design.show_store_name !== false && (
              <h1 className="text-2xl font-extrabold text-white drop-shadow">{storeName}</h1>
            )}
          </div>
          {design.show_operating_hours !== false && (
            <div className="mt-2">
              <OperatingWindowBadge profile={profile} />
            </div>
          )}
          {/* Same rule as the menu CTA: this opens the menu screen, so it stays
              tappable when ordering is off — the customer browses, cannot order. */}
          <button
            type="button"
            onClick={onStartOrder}
            className="mt-4 w-full sm:w-auto self-start rounded-full font-bold text-white shadow-lg active:scale-[0.99] transition"
            style={{
              backgroundColor: 'var(--of-color-primary)',
              padding: '14px 32px',
            }}
          >
            {orderingDisabled ? 'View the menu' : (design.hero_cta_text || 'Start order')}
          </button>
        </div>
      </div>

      {/* Home blocks — the vendor's ordered, toggleable list */}
      {blocks.map(({ block, enabled }) => {
        if (!enabled || !renderers[block]) return null;
        const rendered = renderers[block]();
        return rendered == null ? null : <React.Fragment key={block}>{rendered}</React.Fragment>;
      })}
    </div>
  );
}