import React from 'react';
import { Star } from 'lucide-react';
import FadeIn from '@/components/landing/FadeIn';

// `testimonials` block — three-up quote cards with rating, avatar and role.
export default function TestimonialsBlock({ data = {} }) {
  const { eyebrow, heading, items = [] } = data;
  if (items.length === 0) return null;

  return (
    <section className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-6">
        <FadeIn>
          <div className="text-center mb-16">
            {eyebrow && (
              <span className="inline-block px-4 py-1.5 rounded-full bg-green-100 text-green-700 text-sm font-semibold mb-4">{eyebrow}</span>
            )}
            {heading && <h2 className="text-4xl font-black text-gray-900 mb-4">{heading}</h2>}
          </div>
        </FadeIn>
        <div className="grid md:grid-cols-3 gap-8">
          {items.map((t, i) => (
            <FadeIn key={t.name || i} delay={i * 120}>
              <div className="bg-gradient-to-br from-gray-50 to-white rounded-3xl p-7 border border-gray-100 shadow-sm hover:shadow-lg transition">
                <div className="flex mb-4 gap-0.5">
                  {[...Array(t.rating || 5)].map((_, j) => (
                    <Star key={j} className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                  ))}
                </div>
                <p className="text-gray-700 leading-relaxed mb-6 text-sm">"{t.quote || t.text}"</p>
                <div className="flex items-center gap-3">
                  {t.avatar_url ? (
                    <img src={t.avatar_url} alt={t.name} className="w-10 h-10 rounded-xl object-cover" />
                  ) : (
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold" style={{ backgroundColor: t.color || '#6366F1' }}>
                      {t.avatar || (t.name || '?').charAt(0)}
                    </div>
                  )}
                  <div>
                    <p className="font-bold text-gray-800 text-sm">{t.name}</p>
                    <p className="text-xs text-gray-500">{t.role}</p>
                  </div>
                </div>
              </div>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}