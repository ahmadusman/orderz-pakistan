import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

// Restrained FAQ accordion: white surface, neutral border, accent left bar on open,
// chevron rotates 180°, smooth 200ms height animation via grid-template-rows.
// Used by /gloriafood-alternative. The home page has its own editorial accordion.
export default function ClassicFaqAccordion({ items = [] }) {
  const [open, setOpen] = useState(() => new Set());

  const toggle = (i) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  return (
    <div className="space-y-2">
      {items.map((faq, i) => {
        const isOpen = open.has(i);
        return (
          <div
            key={i}
            className={`relative overflow-hidden rounded-xl border transition-colors duration-200 ${
              isOpen ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <span
              className={`absolute left-0 top-0 bottom-0 w-[3px] bg-blue-600 transition-opacity duration-200 ${
                isOpen ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <button
              type="button"
              onClick={() => toggle(i)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-4 p-5 text-left"
            >
              <span className="font-medium text-slate-900 text-base">{faq.question}</span>
              <ChevronDown
                className={`w-5 h-5 flex-shrink-0 text-slate-500 transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <div
              className="grid transition-[grid-template-rows] duration-200 ease-out"
              style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
            >
              <div className="overflow-hidden">
                <p className="px-5 pb-5 text-slate-600 text-sm leading-relaxed">{faq.answer}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}