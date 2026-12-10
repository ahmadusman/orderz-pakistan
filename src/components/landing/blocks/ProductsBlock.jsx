import React from 'react';
import { ChevronRight } from 'lucide-react';
import FadeIn from '@/components/landing/FadeIn';
import { resolveLandingIcon } from '@/lib/landingIcons';

// `products` block — the icon-card grid of platform modules.
export default function ProductsBlock({ data = {} }) {
  const { eyebrow, heading, subheading, items = [] } = data;
  if (items.length === 0) return null;

  return (
    <section id="products" className="py-24 bg-slate-50">
      <div className="max-w-7xl mx-auto px-6">
        {(eyebrow || heading || subheading) && (
          <FadeIn>
            <div className="text-center mb-16">
              {eyebrow && (
                <span className="inline-block px-4 py-1.5 rounded-full bg-violet-100 text-violet-700 text-sm font-semibold mb-4">{eyebrow}</span>
              )}
              {heading && <h2 className="text-4xl font-black text-gray-900 mb-4">{heading}</h2>}
              {subheading && <p className="text-lg text-gray-500 max-w-2xl mx-auto">{subheading}</p>}
            </div>
          </FadeIn>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {items.map((p, i) => {
            const Icon = resolveLandingIcon(p.icon);
            const color = p.color || '#6366F1';
            const bg = p.bg || '#EEF2FF';
            const body = (
              <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all group cursor-pointer">
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden" style={{ backgroundColor: bg }}>
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.title} className="w-full h-full object-cover" />
                    ) : (
                      <Icon className="w-6 h-6" style={{ color }} />
                    )}
                  </div>
                  {p.tag && (
                    <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ backgroundColor: bg, color }}>{p.tag}</span>
                  )}
                </div>
                <h3 className="font-bold text-gray-800 mb-2">{p.title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{p.text || p.desc}</p>
                <div className="mt-4 flex items-center gap-1 text-xs font-semibold" style={{ color }}>
                  Learn more <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
            return (
              <FadeIn key={p.title || i} delay={i * 50}>
                {p.href ? <a href={p.href}>{body}</a> : body}
              </FadeIn>
            );
          })}
        </div>
      </div>
    </section>
  );
}