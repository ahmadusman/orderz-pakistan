import React from 'react';

// `image` block — a single image with an optional caption.
const WIDTH_CLASS = {
  narrow: 'max-w-2xl',
  medium: 'max-w-4xl',
  wide: 'max-w-6xl',
  full: 'max-w-7xl',
};

export default function ImageBlock({ data = {} }) {
  const { image_url, caption, width = 'wide' } = data;
  if (!image_url) return null;

  return (
    <section className="py-16 bg-white">
      <div className={`mx-auto px-6 ${WIDTH_CLASS[width] || WIDTH_CLASS.wide}`}>
        <div className="rounded-3xl overflow-hidden shadow-xl ring-1 ring-black/5">
          <img src={image_url} alt={caption || ''} className="w-full object-cover" />
        </div>
        {caption && <p className="text-center text-sm text-gray-500 mt-4">{caption}</p>}
      </div>
    </section>
  );
}