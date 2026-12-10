import React from 'react';
import FadeIn from '@/components/landing/FadeIn';

// `stats` block — the four-figure bar directly under the hero.
export default function StatsBlock({ data = {} }) {
  const { items = [], bg_style = 'white' } = data;
  if (items.length === 0) return null;

  const sectionClass = bg_style === 'dark'
    ? 'bg-slate-900'
    : 'bg-white border-b border-gray-100';
  const valueClass = bg_style === 'dark' ? 'text-white' : 'text-gray-900';
  const labelClass = bg_style === 'dark' ? 'text-gray-400' : 'text-gray-500';

  return (
    <section className={sectionClass}>
      <div className="max-w-5xl mx-auto px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
        {items.map((s, i) => (
          <FadeIn key={s.label || i} delay={i * 100}>
            <p className={`text-3xl font-black ${valueClass}`}>{s.value}</p>
            <p className={`text-sm mt-1 ${labelClass}`}>{s.label}</p>
          </FadeIn>
        ))}
      </div>
    </section>
  );
}