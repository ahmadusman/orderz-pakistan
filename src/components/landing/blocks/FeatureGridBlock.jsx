import React from 'react';
import { CheckCircle, ArrowRight } from 'lucide-react';
import FadeIn from '@/components/landing/FadeIn';
import { resolveLandingIcon } from '@/lib/landingIcons';

// `feature_grid` block. Two shapes share the data model:
//   variant 'rows' (default for the seeded page) — alternating image/text rows
//   variant 'grid' — a compact card grid of icon/title/text items
export default function FeatureGridBlock({ data = {} }) {
  const { variant = 'rows', heading, subheading, items = [] } = data;
  if (items.length === 0) return null;

  return (
    <section id="features" className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-6">
        {(heading || subheading) && (
          <FadeIn>
            <div className="text-center mb-16">
              {heading && <h2 className="text-4xl font-black text-gray-900 mb-4">{heading}</h2>}
              {subheading && <p className="text-lg text-gray-500 max-w-2xl mx-auto">{subheading}</p>}
            </div>
          </FadeIn>
        )}
        {variant === 'grid' ? <FeatureGrid items={items} /> : <FeatureRows items={items} />}
      </div>
    </section>
  );
}

function FeatureRows({ items }) {
  return (
    <div className="space-y-28">
      {items.map((f, i) => {
        const accent = f.accent || '#6366F1';
        return (
          <FadeIn key={f.title || i} delay={100}>
            <div className={`grid md:grid-cols-2 gap-16 items-center ${f.reverse ? 'md:grid-flow-dense' : ''}`}>
              <div className={f.reverse ? 'md:col-start-2' : ''}>
                {f.subtitle && (
                  <span className="inline-block px-4 py-1.5 rounded-full text-sm font-semibold mb-4" style={{ backgroundColor: `${accent}18`, color: accent }}>{f.subtitle}</span>
                )}
                <h2 className="text-3xl md:text-4xl font-black text-gray-900 mb-5">{f.title}</h2>
                <p className="text-gray-600 leading-relaxed mb-6">{f.text || f.desc}</p>
                {f.bullets?.length > 0 && (
                  <ul className="space-y-3 mb-8">
                    {f.bullets.map((b) => (
                      <li key={b} className="flex items-center gap-3 text-sm text-gray-700">
                        <CheckCircle className="w-5 h-5 shrink-0" style={{ color: accent }} />
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
                {f.cta?.label && (
                  <a href={f.cta.href || '#'} className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm text-white transition hover:opacity-90" style={{ backgroundColor: accent }}>
                    {f.cta.label} <ArrowRight className="w-4 h-4" />
                  </a>
                )}
              </div>
              <div className={f.reverse ? 'md:col-start-1 md:row-start-1' : ''}>
                {f.image_url && (
                  <div className="rounded-3xl overflow-hidden shadow-2xl ring-1 ring-black/5">
                    <img src={f.image_url} alt={f.title} className="w-full h-72 object-cover" />
                  </div>
                )}
              </div>
            </div>
          </FadeIn>
        );
      })}
    </div>
  );
}

function FeatureGrid({ items }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {items.map((f, i) => {
        const Icon = resolveLandingIcon(f.icon);
        const accent = f.accent || '#6366F1';
        return (
          <FadeIn key={f.title || i} delay={i * 80}>
            <div className="h-full bg-white rounded-2xl p-6 border border-gray-100 shadow-sm hover:shadow-lg transition">
              {f.image_url ? (
                <img src={f.image_url} alt={f.title} className="w-full h-40 object-cover rounded-xl mb-5" />
              ) : (
                <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-5" style={{ backgroundColor: `${accent}18` }}>
                  <Icon className="w-6 h-6" style={{ color: accent }} />
                </div>
              )}
              <h3 className="font-bold text-gray-800 mb-2">{f.title}</h3>
              <p className="text-sm text-gray-500 leading-relaxed">{f.text || f.desc}</p>
            </div>
          </FadeIn>
        );
      })}
    </div>
  );
}