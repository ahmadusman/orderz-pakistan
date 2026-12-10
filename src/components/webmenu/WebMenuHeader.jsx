import React from 'react';
import { Star, MapPin, Heart, MoreHorizontal, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

// Extracted from WebMenu so the Layout Variants hero styles
// (layout_hero_style → header_layout: 'minimal-bar' | 'split' | 'overlay')
// take effect on the web surface, and web_search_placement can move the
// search bar into the header or into a sticky bar.
//
// The 'overlay' branch (default / undefined header_layout) is byte-identical
// to the previous inline render, so a vendor who never opens the Layout
// section sees today's header unchanged.

function StarRating({ rating = 4.3, count = 0 }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} className={`w-4 h-4 ${i <= Math.floor(rating) ? 'text-yellow-400 fill-yellow-400' : i - 0.5 <= rating ? 'text-yellow-400 fill-yellow-200' : 'text-gray-300'}`} />
      ))}
      <span className="text-sm font-semibold text-gray-700 ml-1">{rating}</span>
      {count > 0 && <span className="text-sm text-gray-400">({count.toLocaleString()}+)</span>}
    </div>
  );
}

function SearchInput({ profile, searchQuery, setSearchQuery, className, searchStyle }) {
  const radius = searchStyle === 'square' ? 'rounded-md' : searchStyle === 'minimal' ? 'rounded-sm' : 'rounded-full';
  return (
    <div className={`relative ${className || ''}`}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
      <Input
        placeholder={`Search in ${profile.vendor_store_name}`}
        value={searchQuery}
        onChange={e => setSearchQuery(e.target.value)}
        className={`pl-9 ${radius} bg-white border-gray-200`}
      />
    </div>
  );
}

import OperatingWindowBadge from "@/components/webmenu/OperatingWindowBadge";
import ProfileHeaderButton from "@/components/profile/ProfileHeaderButton";

export default function WebMenuHeader({
  profile, dconf, mxw, operatingHoursText, storeOpenNow,
  searchPlacement, searchQuery, setSearchQuery, onOpenProfile, onSwitchLocation,
}) {
  // "Switch location" — only rendered while this store links sibling branches
  // (WebMenu passes the handler). Purely navigational: it re-opens the picker.
  const switchLocationBtn = onSwitchLocation ? (
    <button
      type="button"
      onClick={onSwitchLocation}
      className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
    >
      <MapPin className="w-3.5 h-3.5" />
      Switch location
    </button>
  ) : null;
  const heroStyle = dconf.header_layout; // 'minimal-bar' | 'split' | 'overlay' | undefined
  const searchEnabled = dconf.show_search_bar !== false;
  const showSearchInHeader = searchPlacement === 'in-header' && searchEnabled;
  const showStickySearch = searchPlacement === 'sticky' && searchEnabled;
  // A sticky search bar and a sticky header would both pin to top-0 and
  // overlap. When the search is sticky, let the search own the top and the
  // header scroll away — cleaner than two stacked sticky elements.
  const headerSticky = showStickySearch ? false : (dconf.sticky_header ?? dconf.web_sticky_header);

  const stickySearchEl = showStickySearch && (
    <div className="sticky top-0 z-20 bg-white border-b border-gray-100">
      <div className={`${mxw} mx-auto px-4 sm:px-6 py-2`}>
        <SearchInput profile={profile} searchQuery={searchQuery} setSearchQuery={setSearchQuery} className="max-w-md" searchStyle={dconf.search_style} />
      </div>
    </div>
  );

  // ── Minimal bar (layout_hero_style: minimal) ──
  if (heroStyle === 'minimal-bar') {
    return (
      <>
        <div className={`bg-white${headerSticky ? ' sticky top-0 z-30 shadow-sm' : ''}`}>
          <div className={`${mxw} mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-3 min-w-0">
              {dconf.show_logo !== false && (
                profile.vendor_logo_url ? (
                  <img src={profile.vendor_logo_url} alt="Logo" className="w-10 h-10 rounded-lg object-cover" />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-gray-200 flex items-center justify-center font-bold text-gray-600">{profile.vendor_store_name?.charAt(0)}</div>
                )
              )}
              {dconf.show_store_name !== false && (
                <h1 className="text-lg font-bold text-gray-900 truncate" style={{ color: dconf.header_text_color || undefined }}>{profile.vendor_store_name}</h1>
              )}
            </div>
            {showSearchInHeader && (
              <SearchInput profile={profile} searchQuery={searchQuery} setSearchQuery={setSearchQuery} className="flex-1 max-w-xs" searchStyle={dconf.search_style} />
            )}
            <div className="flex items-center gap-2 shrink-0 text-sm text-gray-500">
              {switchLocationBtn}
              {onOpenProfile && <ProfileHeaderButton onClick={onOpenProfile} tone="plain" />}
              <span className={storeOpenNow ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>{storeOpenNow ? 'Open' : 'Closed'}</span>
              <span>·</span>
              <span className="hidden sm:inline">{operatingHoursText}</span>
            </div>
          </div>
        </div>
        {stickySearchEl}
      </>
    );
  }

  // ── Split (layout_hero_style: split) ──
  if (heroStyle === 'split') {
    return (
      <>
        <div className={`bg-white${headerSticky ? ' sticky top-0 z-30 shadow-sm' : ''}`}>
          <div className={`${mxw} mx-auto px-4 sm:px-6`}>
            <div className="flex flex-col md:flex-row md:items-stretch mt-4 rounded-2xl overflow-hidden border border-gray-100">
              <div className="md:w-1/2 h-40 sm:h-56 md:h-auto relative">
                {dconf.header_video_enabled && dconf.header_video_url ? (
                  <video src={dconf.header_video_url} autoPlay loop muted={dconf.header_video_muted !== false} playsInline className="w-full h-full object-cover" />
                ) : (dconf.web_header_bg_image || profile.vendor_header_bg_image) ? (
                  <img src={dconf.web_header_bg_image || profile.vendor_header_bg_image} alt="Banner" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-gradient-to-r from-gray-800 to-gray-600" />
                )}
                <div className="absolute inset-0 bg-black/20" />
              </div>
              <div className="md:w-1/2 p-5 flex flex-col justify-center gap-2">
                <div className="flex items-center gap-3">
                  {dconf.show_logo !== false && (profile.vendor_logo_url ? (
                    <img src={profile.vendor_logo_url} alt="Logo" className="w-12 h-12 rounded-lg object-cover border border-gray-100" />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-gray-200 flex items-center justify-center font-bold text-gray-600">{profile.vendor_store_name?.charAt(0)}</div>
                  ))}
                  {dconf.show_store_name !== false && (
                    <h1 className="text-xl font-bold text-gray-900" style={{ color: dconf.header_text_color || undefined, fontSize: dconf.header_text_size ? `${dconf.header_text_size}px` : undefined }}>{profile.vendor_store_name}</h1>
                  )}
                  {switchLocationBtn && <span className="ml-auto">{switchLocationBtn}</span>}
                  {onOpenProfile && <ProfileHeaderButton onClick={onOpenProfile} tone="plain" />}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {dconf.show_rating_in_header !== false && <StarRating rating={4.3} count={profile.review_count || 0} />}
                  {dconf.show_store_description !== false && profile.vendor_description && <span className="text-sm text-gray-500">• {profile.vendor_description.substring(0, 60)}</span>}
                </div>
                {profile.vendor_location?.address && (
                  <div className="flex items-center gap-1 text-sm text-gray-500"><MapPin className="w-3.5 h-3.5 shrink-0" /><span>{profile.vendor_location.address}</span></div>
                )}
                {dconf.show_operating_hours !== false && <div className="flex items-center gap-1 text-sm text-gray-500"><span>🕐</span><span>{operatingHoursText}</span></div>}
                {showSearchInHeader && <SearchInput profile={profile} searchQuery={searchQuery} setSearchQuery={setSearchQuery} className="mt-1 max-w-xs" searchStyle={dconf.search_style} />}
              </div>
            </div>
          </div>
        </div>
        {stickySearchEl}
      </>
    );
  }

  // ── Overlay (default / layout_hero_style: photo) — byte-identical to the
  // previous inline WebMenu header render. ──
  return (
    <>
      <div className={`bg-white${headerSticky ? ' sticky top-0 z-30 shadow-sm' : ''}`}>
        <div className={`${mxw} mx-auto px-4 sm:px-6`}>
          {/* Hero Banner */}
          <div className="relative rounded-2xl overflow-hidden mt-4 h-48 sm:h-64" style={{ height: dconf.header_video_enabled && dconf.header_video_url ? `${dconf.header_video_height || 220}px` : ((dconf.hero_height ?? dconf.web_hero_height) ? `${dconf.hero_height ?? dconf.web_hero_height}px` : undefined) }}>
            {dconf.header_video_enabled && dconf.header_video_url ? (
              <video src={dconf.header_video_url} autoPlay loop muted={dconf.header_video_muted !== false} playsInline className="w-full h-full object-cover" />
            ) : (dconf.web_header_bg_image || profile.vendor_header_bg_image) ? (
              <img src={dconf.web_header_bg_image || profile.vendor_header_bg_image} alt="Banner" className="w-full h-full object-cover" />
            ) : dconf.header_bg ? (
              <div className="w-full h-full" style={{ background: dconf.header_bg_opacity != null && dconf.header_bg_opacity < 100 ? `linear-gradient(to bottom, ${dconf.header_bg}, rgba(0,0,0,0.25))` : dconf.header_bg }} />
            ) : (
              <div className="w-full h-full bg-gradient-to-r from-gray-800 to-gray-600" />
            )}
            {dconf.header_video_enabled && dconf.header_video_url ? (
              <div className="absolute inset-0" style={{ background: `linear-gradient(to bottom, rgba(0,0,0,${(dconf.header_video_overlay ?? 20)/100}), transparent)` }} />
            ) : (
              <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${(dconf.hero_overlay_opacity ?? dconf.image_overlay_opacity ?? 20) / 100})` }} />
            )}
            {/* Top right actions */}
            <div className="absolute top-3 right-3 flex items-center gap-2">
              {onOpenProfile && <ProfileHeaderButton onClick={onOpenProfile} tone="light" />}
              {switchLocationBtn}
              <button className="w-9 h-9 bg-white rounded-full flex items-center justify-center shadow hover:bg-gray-50">
                <Heart className="w-4 h-4 text-gray-600" />
              </button>
              <button className="w-9 h-9 bg-white rounded-full flex items-center justify-center shadow hover:bg-gray-50">
                <MoreHorizontal className="w-4 h-4 text-gray-600" />
              </button>
            </div>
            {/* Logo inside banner — position based on design config */}
            {(() => {
              if (dconf.show_logo === false) return null;
              const pos = dconf.logo_position || 'left';
              const posStyle = pos === 'right'
                ? 'absolute bottom-3 right-4'
                : pos === 'center'
                ? 'absolute bottom-3 left-1/2 -translate-x-1/2'
                : 'absolute bottom-3 left-4';
              const shape = dconf.logo_shape;
              const radius = shape === 'circle' ? 'rounded-full' : shape === 'rounded' ? 'rounded-2xl' : 'rounded-lg';
              const sz = dconf.logo_size || 64;
              return (
                <div className={posStyle}>
                  {profile.vendor_logo_url ? (
                    <img src={profile.vendor_logo_url} alt="Logo" className={`${radius} object-cover border-4 border-white shadow-md bg-white`} style={{ width: sz, height: sz }} />
                  ) : (
                    <div className={`${radius} bg-gray-200 border-4 border-white shadow-md flex items-center justify-center text-2xl font-bold text-gray-600`} style={{ width: sz, height: sz }}>
                      {profile.vendor_store_name?.charAt(0)}
                    </div>
                  )}
                </div>
              );
            })()}
            {/* Hero text content overlay (from Web Menu Studio) */}
            {(() => {
              const dc = dconf;
              if (!dc.hero_enabled || !(dc.hero_headline || dc.hero_subheadline || dc.hero_cta_enabled)) return null;
              const justify = dc.hero_text_position === 'top' ? 'flex-start' : dc.hero_text_position === 'bottom' ? 'flex-end' : 'center';
              const align = dc.hero_text_align === 'left' ? 'flex-start' : dc.hero_text_align === 'right' ? 'flex-end' : 'center';
              return (
                <div className="absolute inset-0 flex px-6 sm:px-8"
                  style={{ flexDirection: 'column', justifyContent: justify, alignItems: align, textAlign: dc.hero_text_align || 'center', pointerEvents: 'none' }}>
                  {dc.hero_headline && (
                    <h2 className="font-bold leading-tight max-w-2xl" style={{ color: dc.hero_text_color || '#FFFFFF', fontSize: 'clamp(20px, 3vw, 34px)', textShadow: '0 2px 6px rgba(0,0,0,0.5)' }}>{dc.hero_headline}</h2>
                  )}
                  {dc.hero_subheadline && (
                    <p className="leading-snug mt-1 max-w-xl" style={{ color: dc.hero_text_color || '#FFFFFF', fontSize: 'clamp(13px, 1.6vw, 17px)', opacity: 0.95, textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>{dc.hero_subheadline}</p>
                  )}
                  {dc.hero_cta_enabled && dc.hero_cta_text && (
                    <a href={dc.hero_cta_url || '#'} target={dc.hero_cta_url?.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer"
                      onClick={(e) => { if (!dc.hero_cta_url) e.preventDefault(); }}
                      className="mt-3 inline-block text-sm font-semibold px-5 py-2.5" style={{ background: dc.button_style === 'outline' ? 'transparent' : (dc.primary_color || '#2563EB'), color: dc.button_style === 'outline' ? (dc.primary_color || '#2563EB') : '#FFFFFF', border: dc.button_style === 'outline' ? `2px solid ${dc.primary_color || '#2563EB'}` : 'none', borderRadius: dc.button_shape === 'pill' ? '999px' : dc.button_shape === 'square' ? '0' : '8px', pointerEvents: 'auto' }}>
                      {dc.hero_cta_text}
                    </a>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Store Info */}
          <div className="mt-4 pb-4">
            {dconf.show_store_name !== false && (
              <h1 className="text-2xl font-bold text-gray-900" style={{ color: dconf.header_text_color || undefined, fontSize: dconf.header_text_size ? `${dconf.header_text_size}px` : undefined }}>{profile.vendor_store_name}</h1>
            )}
            <div className="flex flex-wrap items-center gap-2 mt-1">
              {dconf.show_rating_in_header !== false && <StarRating rating={4.3} count={profile.review_count || 0} />}
              {dconf.show_store_description !== false && profile.vendor_description && (
                <span className="text-sm text-gray-500">• {profile.vendor_description.substring(0, 60)}</span>
              )}
            </div>
            {profile.vendor_location?.address && (
              <div className="flex items-center gap-1 mt-1.5 text-sm text-gray-500">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>{profile.vendor_location.address}</span>
              </div>
            )}
            {(profile.vendor_phone || profile.vendor_whatsapp) && (
              <div className="flex items-center gap-1 mt-1 text-sm text-gray-500">
                <span>📞</span>
                <span>{profile.vendor_phone || profile.vendor_whatsapp}</span>
              </div>
            )}
            {dconf.show_operating_hours !== false && (
              <div className="flex items-center gap-1 mt-1 text-sm text-gray-500">
                <OperatingWindowBadge profile={profile} />
              </div>
            )}
            {showSearchInHeader && (
              <div className="mt-3">
                <SearchInput profile={profile} searchQuery={searchQuery} setSearchQuery={setSearchQuery} className="max-w-md" searchStyle={dconf.search_style} />
              </div>
            )}
          </div>
        </div>
      </div>
      {stickySearchEl}
    </>
  );
}