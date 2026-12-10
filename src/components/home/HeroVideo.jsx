import React from 'react';

// Landscape hero demo video. Sits in the hero's right column where the
// commission calculator used to live. Muted autoplay + loop + controls.
export default function HeroVideo({ src }) {
  return (
    <div className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-2xl border border-blue-100 bg-gray-900">
      <video
        src={src}
        className="w-full h-full object-cover"
        autoPlay
        loop
        muted
        playsInline
        controls
      />
    </div>
  );
}