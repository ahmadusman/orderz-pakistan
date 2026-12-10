import React from 'react';

// One full-width promo banner for the shell-based Classic designs. The list is
// the shell's menu banner array (design.menu_banners, falling back to the
// vendor's existing design.showcase_banners — both [{ image_url, link }]) and
// each design places them between category sections by index, cycling through
// the list.
export default function ClassicBanner({ banners = [], index = 0, padded = true }) {
  const banner = banners.length ? banners[index % banners.length] : null;
  if (!banner?.image_url) return null;

  const img = (
    <img
      src={banner.image_url}
      alt=""
      style={{ width: '100%', display: 'block', borderRadius: 14, objectFit: 'cover' }}
    />
  );

  return (
    <div style={padded ? { padding: '12px 16px 0' } : { paddingTop: 12 }}>
      {banner.link ? (
        <a href={banner.link} target="_blank" rel="noopener noreferrer" style={{ display: 'block' }}>
          {img}
        </a>
      ) : img}
    </div>
  );
}