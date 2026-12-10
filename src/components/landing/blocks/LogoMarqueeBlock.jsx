import React from 'react';
import FadeIn from '@/components/landing/FadeIn';
import IntegrationMarquee from '@/components/landing/IntegrationMarquee';

// `logo_marquee` block.
//   variant 'integrations' — the dark band wrapping the live IntegrationMarquee
//   default — a plain scrolling row of the block's own items
export default function LogoMarqueeBlock({ data = {} }) {
  const { variant, eyebrow, heading, subheading, items = [] } = data;

  if (variant === 'integrations') {
    return (
      <section className="py-20 bg-gradient-to-br from-slate-900 to-gray-900">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <FadeIn>
            {eyebrow && (
              <span className="inline-block px-4 py-1.5 rounded-full bg-white/10 text-white/80 text-sm font-semibold mb-4">{eyebrow}</span>
            )}
            {heading && <h2 className="text-3xl font-black text-white mb-4">{heading}</h2>}
            {subheading && <p className="text-gray-400 max-w-xl mx-auto mb-12">{subheading}</p>}
          </FadeIn>
          <IntegrationMarquee variant="dark" />
        </div>
      </section>
    );
  }

  if (items.length === 0) return null;

  return (
    <section className="py-16 bg-white border-y border-gray-100">
      <div className="max-w-7xl mx-auto px-6 text-center">
        {heading && <h2 className="text-2xl font-black text-gray-900 mb-8">{heading}</h2>}
        <div className="flex flex-wrap items-center justify-center gap-10">
          {items.map((item, i) => (
            <div key={item.name || i} className="flex items-center gap-2 text-gray-500">
              {item.logo_url ? (
                <img src={item.logo_url} alt={item.name} className="h-8 object-contain" />
              ) : null}
              <span className="text-sm font-semibold">{item.name}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}