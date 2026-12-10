import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';

// Only integrations that are live and working belong here. Adding an entry
// before the integration actually ships is a false capability claim.
const DEFAULT_INTEGRATIONS = [
  { name: 'WhatsApp', slug: 'whatsapp', color: '#25D366' },
  { name: 'Google Maps', slug: 'googlemaps', color: '#4285F4' },
  { name: 'Google Drive', slug: 'googledrive', color: '#1FA463' },
];

function Logo({ item, broken, onBroken }) {
  if (item.logo_url) {
    return <img src={item.logo_url} alt={item.name} loading="lazy" />;
  }
  if (item.slug && !broken.has(item.slug)) {
    return (
      <img
        src={`https://cdn.simpleicons.org/${item.slug}/${item.color.replace('#', '')}`}
        alt={item.name}
        loading="lazy"
        onError={() => onBroken(item.slug)}
      />
    );
  }
  return <i style={{ backgroundColor: item.color }} />;
}

// variant="editorial" renders the warm-paper marquee used on the home page.
// Other variants keep the original look for any other page that uses them.
export default function IntegrationMarquee({ variant = 'light' }) {
  const [broken, setBroken] = useState(new Set());
  const [items, setItems] = useState(DEFAULT_INTEGRATIONS);

  useEffect(() => {
    let cancelled = false;
    base44.entities.IntegrationItem.list('sort_order', 200)
      .then((res) => {
        if (cancelled) return;
        const active = (res || []).filter(i => i.is_active !== false);
        if (active.length > 0) setItems(active);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const onBroken = (slug) =>
    setBroken((prev) => {
      if (prev.has(slug)) return prev;
      const next = new Set(prev);
      next.add(slug);
      return next;
    });

  if (variant === 'editorial') {
    const quad = [...items, ...items, ...items, ...items];
    return (
      <section className="int">
        <h3>Integrates with everything you use</h3>
        <p>POS, payments, delivery &amp; marketing — all connected.</p>
        <div className="mq">
          {quad.map((item, i) => (
            <div className="pill" key={`${item.slug || item.name}-${i}`}>
              <Logo item={item} broken={broken} onBroken={onBroken} />
              {item.name}
            </div>
          ))}
        </div>
      </section>
    );
  }

  const dark = variant === 'dark';
  const sectionBg = dark ? 'bg-gradient-to-br from-slate-900 to-gray-900' : 'bg-gray-50';
  const pillClass = dark
    ? 'bg-white/10 border border-white/10 backdrop-blur text-white'
    : 'bg-white border border-gray-200 shadow-sm text-gray-700';
  const fadeFrom = dark ? 'from-slate-900' : 'from-gray-50';
  const titleClass = dark ? 'text-white' : 'text-gray-800';
  const subClass = dark ? 'text-gray-400' : 'text-gray-500';
  const doubled = [...items, ...items];

  return (
    <div className={`${sectionBg} py-14 overflow-hidden`}>
      <div className="max-w-7xl mx-auto px-6 text-center mb-8">
        <h3 className={`text-2xl font-bold ${titleClass}`}>Integrates with everything you use</h3>
        <p className={`${subClass} text-sm mt-1`}>POS, payments, delivery & marketing — all connected.</p>
      </div>
      <div className="relative overflow-hidden">
        <div className={`pointer-events-none absolute inset-y-0 left-0 w-20 md:w-32 bg-gradient-to-r ${fadeFrom} to-transparent z-10`} />
        <div className={`pointer-events-none absolute inset-y-0 right-0 w-20 md:w-32 bg-gradient-to-l ${fadeFrom} to-transparent z-10`} />
        <div className="flex w-max animate-marquee hover:[animation-play-state:paused] gap-4">
          {doubled.map((item, i) => (
            <div
              key={`${item.slug || item.name}-${i}`}
              className={`flex items-center gap-2.5 px-5 py-3 rounded-2xl shrink-0 ${pillClass}`}
            >
              {item.logo_url || (item.slug && !broken.has(item.slug)) ? (
                <img
                  src={item.logo_url || `https://cdn.simpleicons.org/${item.slug}/${item.color.replace('#', '')}`}
                  alt={item.name}
                  className="w-7 h-7 object-contain"
                  loading="lazy"
                  onError={() => item.slug && onBroken(item.slug)}
                />
              ) : (
                <span className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0" style={{ backgroundColor: item.color }}>
                  {item.name.charAt(0)}
                </span>
              )}
              <span className="text-sm font-semibold whitespace-nowrap">{item.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}