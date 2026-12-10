import React from 'react';
import { Store, Utensils, ShoppingBag } from 'lucide-react';

// POS entry screen: the store identity on top and the two ways an order starts —
// DINE IN (pick a table next) or TAKE OUT (straight to the order view). Nothing
// else lives here; ringing items happens in the order view behind it.
export default function POSEntryScreen({ vendorName, logoUrl, terminalName, onDineIn, onTakeOut }) {
  const initials = (vendorName || 'Store')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  return (
    <div className="h-screen bg-[#151c27] flex flex-col items-center justify-center px-6">
      <div className="flex flex-col items-center mb-10">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={vendorName || 'Store logo'}
            className="w-20 h-20 rounded-2xl object-cover bg-[#1e2735] border border-white/10"
          />
        ) : (
          <div className="w-20 h-20 rounded-2xl bg-blue-600 flex items-center justify-center text-white text-2xl font-bold">
            {initials || <Store className="w-8 h-8" />}
          </div>
        )}
        <h1 className="mt-4 text-2xl font-bold text-white text-center">{vendorName || 'Store'}</h1>
        {terminalName && (
          <p className="mt-1 text-xs text-gray-400">{terminalName}</p>
        )}
      </div>

      <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-5">
        <button
          onClick={onDineIn}
          className="group h-44 rounded-2xl bg-[#1e2735] border-2 border-white/10 hover:border-blue-500 hover:bg-[#243044] transition flex flex-col items-center justify-center gap-3"
        >
          <Utensils className="w-10 h-10 text-blue-400" />
          <span className="text-xl font-bold tracking-wide text-white">DINE IN</span>
          <span className="text-[11px] text-gray-400">Choose a table</span>
        </button>

        <button
          onClick={onTakeOut}
          className="group h-44 rounded-2xl bg-[#1e2735] border-2 border-white/10 hover:border-emerald-500 hover:bg-[#243044] transition flex flex-col items-center justify-center gap-3"
        >
          <ShoppingBag className="w-10 h-10 text-emerald-400" />
          <span className="text-xl font-bold tracking-wide text-white">TAKE OUT</span>
          <span className="text-[11px] text-gray-400">Start an order</span>
        </button>
      </div>
    </div>
  );
}