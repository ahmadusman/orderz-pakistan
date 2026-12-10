import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import FadeIn from '@/components/landing/FadeIn';

// `faq` block — collapsible question/answer list.
export default function FaqBlock({ data = {} }) {
  const { heading, items = [] } = data;
  const [open, setOpen] = useState(null);
  if (items.length === 0) return null;

  return (
    <section className="py-24 bg-slate-50">
      <div className="max-w-3xl mx-auto px-6">
        {heading && (
          <FadeIn>
            <h2 className="text-4xl font-black text-gray-900 text-center mb-12">{heading}</h2>
          </FadeIn>
        )}
        <div className="space-y-3">
          {items.map((item, i) => {
            const isOpen = open === i;
            return (
              <div key={item.q || i} className="bg-white rounded-2xl border border-gray-100 shadow-sm">
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left"
                >
                  <span className="font-bold text-gray-800 text-sm">{item.q}</span>
                  <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && <p className="px-6 pb-5 text-sm text-gray-600 leading-relaxed">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}