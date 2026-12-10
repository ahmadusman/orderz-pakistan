import React from 'react';

// Miniature of a Classic design for the Design Studio picker. Pure CSS and the
// vendor's own primary colour, so the tile previews the selection instead of
// showing a stock image. Add a branch here when a new Classic design ships.

export default function ClassicDesignThumb({ design, color }) {
  const brand = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#3B82F6';

  if (design === 'design1') {
    return (
      <div className="h-20 rounded-md overflow-hidden border border-gray-200 bg-white">
        <div style={{ background: `linear-gradient(135deg, ${brand}, ${brand}cc)`, padding: '5px 5px 8px' }}>
          <div className="flex items-center gap-1">
            <span style={{ width: 8, height: 8, borderRadius: 999, background: '#fff' }} />
            <span style={{ height: 2, width: 22, borderRadius: 2, background: 'rgba(255,255,255,0.85)' }} />
          </div>
          <div style={{ height: 16, marginTop: 4, borderRadius: 3, background: 'rgba(255,255,255,0.28)' }} />
        </div>
        <div className="flex gap-1 px-1.5 pt-1.5">
          <span style={{ width: 12, height: 12, borderRadius: 4, background: '#f3f4f6' }} />
          <span style={{ width: 12, height: 12, borderRadius: 4, background: '#f3f4f6' }} />
          <span style={{ width: 12, height: 12, borderRadius: 4, background: '#f3f4f6' }} />
          <span style={{ width: 12, height: 12, borderRadius: 4, background: '#f3f4f6' }} />
        </div>
        <div className="flex gap-1 px-1.5 pt-1.5">
          <span style={{ width: 20, height: 14, borderRadius: 3, background: brand }} />
          <span style={{ width: 20, height: 14, borderRadius: 3, background: brand }} />
        </div>
        <div className="px-1.5 pt-1.5 space-y-1">
          <span className="block" style={{ height: 2, borderRadius: 2, background: '#e5e7eb' }} />
          <span className="block" style={{ height: 2, width: '70%', borderRadius: 2, background: '#e5e7eb' }} />
        </div>
      </div>
    );
  }

  if (design === 'design2') {
    return (
      <div className="h-20 rounded-md overflow-hidden border border-gray-200 bg-white">
        {/* Dark video card — stays dark whatever the brand colour, with the
            brand only as accents (promo percentage, search ring, map button). */}
        <div style={{ position: 'relative', background: '#14161a', padding: '5px 5px 14px' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(9,10,13,0.2), rgba(9,10,13,0.85))' }} />
          <div className="relative flex items-center justify-between">
            <span style={{ width: 7, height: 7, borderRadius: 999, background: 'rgba(255,255,255,0.55)' }} />
            <span style={{ height: 2, width: 26, borderRadius: 2, background: 'rgba(255,255,255,0.75)' }} />
            <span style={{ width: 7, height: 7, borderRadius: 999, background: 'rgba(255,255,255,0.55)' }} />
          </div>
          <div className="relative pt-2">
            <span style={{ display: 'block', height: 3, width: '62%', borderRadius: 2, background: 'rgba(255,255,255,0.9)' }} />
            <span style={{ display: 'block', marginTop: 2, height: 3, width: 12, borderRadius: 2, background: brand }} />
          </div>
        </div>
        {/* Search pill + map button straddling the card's bottom edge. */}
        <div className="flex items-center gap-1 px-1.5" style={{ marginTop: -6 }}>
          <span className="flex-1" style={{ height: 8, borderRadius: 999, background: '#fff', border: '1px solid #e5e7eb' }} />
          <span style={{ width: 8, height: 8, borderRadius: 3, background: brand }} />
        </div>
        <div className="flex gap-1 px-1.5 pt-1.5">
          <span style={{ width: 13, height: 13, borderRadius: 4, background: '#f3f4f6' }} />
          <span style={{ width: 13, height: 13, borderRadius: 4, background: '#f3f4f6' }} />
          <span style={{ width: 13, height: 13, borderRadius: 4, background: '#f3f4f6' }} />
          <span style={{ width: 13, height: 13, borderRadius: 4, background: '#f3f4f6' }} />
        </div>
        <div className="flex gap-1 px-1.5 pt-1.5">
          <span style={{ width: 24, height: 16, borderRadius: 3, background: '#f9fafb', border: '1px solid #eef0f2' }} />
          <span style={{ width: 24, height: 16, borderRadius: 3, background: '#f9fafb', border: '1px solid #eef0f2' }} />
        </div>
      </div>
    );
  }

  return (
    <div className="h-20 rounded-md overflow-hidden border border-gray-200 bg-white p-1.5">
      <span className="block" style={{ height: 4, width: '55%', borderRadius: 2, background: '#d1d5db' }} />
      <div className="flex gap-1 pt-1.5">
        <span style={{ width: 16, height: 16, borderRadius: 3, background: '#f3f4f6' }} />
        <span style={{ width: 16, height: 16, borderRadius: 3, background: '#f3f4f6' }} />
        <span style={{ width: 16, height: 16, borderRadius: 3, background: '#f3f4f6' }} />
      </div>
      <div className="pt-1.5 space-y-1">
        <span className="block" style={{ height: 5, borderRadius: 2, background: '#f3f4f6' }} />
        <span className="block" style={{ height: 5, borderRadius: 2, background: '#f3f4f6' }} />
        <span className="block" style={{ height: 5, width: '80%', borderRadius: 2, background: '#f3f4f6' }} />
      </div>
    </div>
  );
}