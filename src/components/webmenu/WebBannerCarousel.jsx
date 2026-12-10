import React, { useState, useEffect } from 'react';
import { getBannerSize } from '@/lib/bannerSize';
import PromoBannerCountdown from '@/components/menu/PromoBannerCountdown';

// Web counterpart of the mobile banner carousel (CustomerMenu ~L1751).
// Reads the same vendor_banners records. Opt-in on web (show_banner_carousel
// === true, gated at the call site). Autoplay honours carousel_interval
// (seconds; 0 = off) — the same effect runs on the mobile carousel so a preset
// that sets an interval auto-advances on both surfaces (parity).
const FONT_WEIGHT_MAP = { normal: '400', medium: '500', semibold: '600', bold: '700' };

export default function WebBannerCarousel({ banners, menuItems, onItemClick, onNavigateCategory, storeOpen, carouselInterval = 0 }) {
  const activeBanners = (banners || []).filter((b) => b.is_active);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (!carouselInterval || activeBanners.length <= 1) return;
    const t = setInterval(
      () => setIdx((p) => (p + 1) % activeBanners.length),
      carouselInterval * 1000
    );
    return () => clearInterval(t);
  }, [carouselInterval, activeBanners.length]);

  if (!activeBanners.length) return null;
  const banner = activeBanners[idx] || activeBanners[0];
  const rounded = banner.corner_style === 'rounded';

  const handleClick = () => {
    if (!storeOpen) return;
    if (banner.external_url) { window.open(banner.external_url, '_blank', 'noopener,noreferrer'); return; }
    if (banner.linked_category_id) { onNavigateCategory?.(banner.linked_category_id); return; }
    if (banner.linked_product_id) {
      const linked = (menuItems || []).find((i) => i.id === banner.linked_product_id);
      if (linked) onItemClick?.(linked);
    }
  };

  return (
    <div className="mb-6">
      <div
        className="relative w-full overflow-hidden cursor-pointer"
        style={{ borderRadius: rounded ? '12px' : '0' }}
        onClick={handleClick}
      >
        {banner.banner_type === 'promo' ? (
          <div
            className="w-full"
            style={{
              background: banner.promo_config?.bg_gradient || '#EC4899',
              borderRadius: `${banner.promo_config?.border_radius || 20}px`,
              padding: '20px',
              minHeight: '150px',
            }}
          >
            <div
              className={`flex items-center gap-4 h-full ${
                banner.promo_config?.layout === 'image-right' ? 'flex-row-reverse' : ''
              } ${banner.promo_config?.layout === 'center' ? 'flex-col text-center justify-center' : ''}`}
            >
              {banner.promo_config?.image_url && banner.promo_config?.layout !== 'center' && (
                <div className="flex-shrink-0">
                  <img
                    src={banner.promo_config.image_url}
                    alt="Promo"
                    className="w-32 h-32 md:w-40 md:h-40 object-cover rounded-2xl"
                  />
                </div>
              )}
              <div
                className={`flex-1 flex flex-col ${
                  banner.promo_config?.text_align === 'center'
                    ? 'text-center items-center'
                    : banner.promo_config?.text_align === 'right'
                    ? 'text-right items-end'
                    : 'text-left items-start'
                }`}
              >
                {(() => {
                  const pc = banner.promo_config;
                  const wm = FONT_WEIGHT_MAP;
                  const fs = pc?.font_italic ? 'italic' : 'normal';
                  return (
                    <>
                      {pc?.title && (
                        <p
                          className="mb-2"
                          style={{
                            color: pc.title_color || '#FFFFFF',
                            fontSize: `${pc.title_size || 16}px`,
                            fontWeight: wm[pc.font_weight] || '600',
                            fontStyle: fs,
                          }}
                        >
                          {pc.title}
                        </p>
                      )}
                      {pc?.highlight_text && (
                        <p
                          className="mb-2"
                          style={{
                            color: pc.highlight_color || '#FFEB3B',
                            fontSize: `${pc.highlight_size || 32}px`,
                            lineHeight: '1.2',
                            fontWeight: wm[pc.font_weight] || '700',
                            fontStyle: fs,
                          }}
                        >
                          {pc.highlight_text}
                        </p>
                      )}
                      {pc?.subtitle && (
                        <p
                          className="mb-2"
                          style={{
                            color: pc.subtitle_color || '#FFFFFF',
                            fontSize: `${pc.subtitle_size || 14}px`,
                            fontWeight: wm[pc.font_weight] || '500',
                            fontStyle: fs,
                          }}
                        >
                          {pc.subtitle}
                        </p>
                      )}
                      {pc?.code_text && (
                        <p
                          style={{
                            color: pc.code_color || '#FFFFFF',
                            fontSize: `${pc.code_size || 18}px`,
                            fontWeight: wm[pc.font_weight] || '700',
                            fontStyle: fs,
                          }}
                        >
                          {pc.code_text}
                        </p>
                      )}
                    </>
                  );
                })()}
                {banner.promo_config?.show_countdown && banner.promo_config?.countdown_end_time && (
                  <PromoBannerCountdown
                    endTime={banner.promo_config.countdown_end_time}
                    textColor={banner.promo_config.title_color || '#FFFFFF'}
                  />
                )}
              </div>
              {banner.promo_config?.image_url && banner.promo_config?.layout === 'center' && (
                <div className="mt-3">
                  <img
                    src={banner.promo_config.image_url}
                    alt="Promo"
                    className="w-28 h-28 md:w-32 md:h-32 object-cover rounded-2xl mx-auto"
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <img
            src={banner.image_url}
            alt="Banner"
            className={`w-full ${getBannerSize(banner).height} object-cover transition-all duration-300`}
            style={{ borderRadius: rounded ? '12px' : '0' }}
          />
        )}

        {activeBanners.length > 1 && (
          <>
            <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex gap-2 z-20">
              {activeBanners.map((_, i) => (
                <button
                  key={i}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIdx(i);
                  }}
                  className={`w-2 h-2 rounded-full transition-all ${
                    i === idx ? 'w-8 bg-white' : 'bg-white/50 hover:bg-white/75'
                  }`}
                  aria-label={`Go to banner ${i + 1}`}
                />
              ))}
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIdx((p) => (p === 0 ? activeBanners.length - 1 : p - 1));
              }}
              className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 bg-black/50 hover:bg-black/70 rounded-full flex items-center justify-center text-white transition text-2xl z-20"
              aria-label="Previous banner"
            >
              ‹
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIdx((p) => (p + 1) % activeBanners.length);
              }}
              className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 bg-black/50 hover:bg-black/70 rounded-full flex items-center justify-center text-white transition text-2xl z-20"
              aria-label="Next banner"
            >
              ›
            </button>
            <div className="absolute top-4 right-4 bg-black/60 text-white text-sm px-3 py-1 rounded-full z-20">
              {idx + 1} / {activeBanners.length}
            </div>
          </>
        )}
      </div>
    </div>
  );
}