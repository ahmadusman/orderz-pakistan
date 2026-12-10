import React from 'react';
import { ArrowRight } from 'lucide-react';
import FadeIn from '@/components/landing/FadeIn';

// `cta_banner` block — the closing call-to-action band.
export default function CtaBannerBlock({ data = {} }) {
  const { heading, text, bg_style = 'violet', button, secondary_button } = data;
  if (!heading && !text) return null;

  const sectionClass = bg_style === 'dark'
    ? 'py-24 bg-gradient-to-br from-slate-900 to-gray-900'
    : bg_style === 'light'
      ? 'py-24 bg-slate-50'
      : 'py-24 bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600';
  const isViolet = bg_style !== 'dark' && bg_style !== 'light';

  return (
    <section className={`${sectionClass} relative overflow-hidden`}>
      {isViolet && (
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '32px 32px' }} />
      )}
      <div className="max-w-4xl mx-auto px-6 text-center relative">
        <FadeIn>
          {heading && <h2 className={`text-4xl md:text-5xl font-black mb-5 ${isViolet ? 'text-white' : 'text-gray-900'}`}>{heading}</h2>}
          {text && (
            <p className={`text-lg mb-10 max-w-2xl mx-auto ${isViolet ? 'text-white/80' : 'text-gray-600'}`}>{text}</p>
          )}
          <div className="flex flex-wrap justify-center gap-4">
            {button?.label && (
              <a href={button.href || '#'} className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-white text-violet-700 font-bold text-sm hover:opacity-90 transition shadow-xl">
                {button.label} <ArrowRight className="w-4 h-4" />
              </a>
            )}
            {secondary_button?.label && (
              <a href={secondary_button.href || '#'} className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-white/15 border border-white/30 text-white font-bold text-sm hover:bg-white/25 transition">
                {secondary_button.label}
              </a>
            )}
          </div>
        </FadeIn>
      </div>
    </section>
  );
}