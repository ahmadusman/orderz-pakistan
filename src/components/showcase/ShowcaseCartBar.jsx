import React from 'react';
import { ShoppingBag } from 'lucide-react';

// Showcase web layout: the cart entry point. A sticky full-width bar on phones
// and a floating pill in the bottom-right corner on desktop — both open the
// same checkout dialog.
export default function ShowcaseCartBar({ count = 0, total = 0, currency = 'USD', primary = '#111827', onOpen }) {
  if (!count) return null;
  const label = `${count} item${count === 1 ? '' : 's'} · ${currency} ${total.toFixed(2)}`;

  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        className="sm:hidden fixed bottom-0 inset-x-0 z-40 flex items-center justify-between gap-3 px-5 py-3.5 text-white shadow-2xl"
        style={{ backgroundColor: primary }}
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <ShoppingBag className="w-4 h-4" />
          {label}
        </span>
        <span className="text-sm font-bold">View cart</span>
      </button>

      <button
        type="button"
        onClick={onOpen}
        className="hidden sm:inline-flex fixed bottom-6 right-6 z-40 items-center gap-2.5 rounded-full px-5 py-3 text-white shadow-2xl hover:opacity-95 transition"
        style={{ backgroundColor: primary }}
      >
        <ShoppingBag className="w-5 h-5" />
        <span className="text-sm font-semibold">{label}</span>
      </button>
    </>
  );
}