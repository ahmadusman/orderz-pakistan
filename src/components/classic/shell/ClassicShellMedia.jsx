import React from 'react';

// Header media shared by every shell-based Classic design. Same field order as
// the web header: the vendor's header video (looping, muted, inline) wins,
// then the header image, then a brand-colour gradient. Nothing new is stored —
// these are the existing design_config / profile fields.
export default function ClassicShellMedia({ profile, design = {}, storeName, isStoreOpen = true }) {
  const hasVideo = !!(design.header_video_enabled && design.header_video_url);
  const image = design.showcase_hero_image || design.web_header_bg_image || profile?.vendor_header_bg_image || '';
  const height = Number(design.header_video_height) || 190;
  const tagline = design.showcase_tagline || profile?.vendor_location?.address || '';
  const overlay = hasVideo
    ? (design.header_video_overlay ?? 20) / 100
    : (design.image_overlay_opacity ?? 45) / 100;

  return (
    <div style={{ position: 'relative', height, overflow: 'hidden', backgroundColor: 'var(--brand)' }}>
      {hasVideo ? (
        <video
          src={design.header_video_url}
          poster={design.header_video_poster || undefined}
          autoPlay
          loop
          muted={design.header_video_muted !== false}
          playsInline
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : image ? (
        <img
          src={image}
          alt={storeName}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : (
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(150deg, var(--brand), var(--brand-2))' }} />
      )}

      <div
        style={{
          position: 'absolute', inset: 0,
          background: `linear-gradient(to top, rgba(0,0,0,${overlay}) 0%, rgba(0,0,0,${overlay * 0.4}) 60%, transparent 100%)`,
        }}
      />

      <div style={{ position: 'absolute', left: 16, right: 16, bottom: 12, color: '#fff' }}>
        {design.show_store_name !== false && (
          <h1 style={{ fontSize: 19, fontWeight: 800, lineHeight: 1.2, textShadow: '0 1px 6px rgba(0,0,0,0.4)' }}>
            {storeName}
          </h1>
        )}
        <p style={{ fontSize: 11.5, fontWeight: 600, opacity: 0.95, textShadow: '0 1px 4px rgba(0,0,0,0.4)' }}>
          {isStoreOpen ? 'Open now' : 'Closed'}{tagline ? ` · ${tagline}` : ''}
        </p>
      </div>
    </div>
  );
}