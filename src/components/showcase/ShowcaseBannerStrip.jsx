import React from 'react';

// Showcase web layout: a full-width promo banner inserted between product
// sections. `link` is optional — a banner without one is display-only.
export default function ShowcaseBannerStrip({ banner }) {
  if (!banner?.image_url) return null;
  const img = (
    <img
      src={banner.image_url}
      alt=""
      className="w-full rounded-2xl object-cover max-h-[280px] hover:opacity-95 transition"
    />
  );
  if (!banner.link) return <div>{img}</div>;
  const external = /^https?:\/\//i.test(banner.link);
  return (
    <a
      href={banner.link}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
    >
      {img}
    </a>
  );
}