import React, { useState } from 'react';
import { ArrowLeft, Search, Star, Clock, Plus, Minus } from 'lucide-react';

/**
 * Foodgo-style product detail page (full-screen overlay).
 * Hero image, product name, rating + delivery time, description,
 * a "Spicy" slider, a portion selector, and a price + ORDER NOW action bar.
 */
export default function FoodgoProductDetail({ item, currency, categories, primary, onClose, onOrder, previewMode = false, orderingDisabled = false }) {
  const [spicy, setSpicy] = useState(2);
  const [portion, setPortion] = useState(1);
  // Double-tap guard: disable ORDER NOW the moment it is pressed so a fast
  // second tap cannot add the item twice. The parent closes this overlay on
  // success; if the add is rejected (store closed) re-enable after 500ms.
  const [ordering, setOrdering] = useState(false);

  const cat = (categories || []).find(c => c.id === item.category_id);
  const rating = item.rating || 4.9;
  const unit = item.base_price || 0;
  const total = unit * portion;

  return (
    <div className={previewMode ? 'absolute inset-0 z-[100] overflow-y-auto' : 'fixed inset-0 z-[100] overflow-y-auto'} style={{ backgroundColor: '#1A1A1A' }}>
      {/* Top bar */}
      <div className="flex items-center justify-between px-5 pt-5 pb-3 text-white">
        <button onClick={onClose} className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center" aria-label="back">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center" aria-label="search">
          <Search className="w-5 h-5" />
        </button>
      </div>

      {/* Hero image */}
      <div className="px-5">
        <div className="aspect-[4/3] rounded-3xl overflow-hidden bg-gray-800 flex items-center justify-center">
          {item.image_url ? <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" /> : <span className="text-5xl">🍔</span>}
        </div>
      </div>

      {/* Content card */}
      <div className="mt-5 rounded-t-[32px] bg-white px-6 pt-6 pb-8 min-h-[55vh]">
        <h1 className="text-2xl font-bold text-gray-900 leading-tight">{item.name} {cat ? cat.name : ''}</h1>

        <div className="flex items-center gap-2 mt-2">
          <Star className="w-4 h-4 fill-current" style={{ color: '#F9A825' }} />
          <span className="text-sm font-semibold text-gray-800">{rating}</span>
          <span className="text-gray-300">—</span>
          <Clock className="w-4 h-4 text-gray-400" />
          <span className="text-sm text-gray-500">26 mins</span>
        </div>

        <p className="text-sm text-gray-500 mt-3 leading-relaxed">
          {item.description || 'A delicious item prepared fresh with quality ingredients, packed with flavor in every bite.'}
        </p>

        {/* Spicy slider */}
        <div className="mt-6">
          <span className="font-semibold text-gray-800">Spicy</span>
          <input type="range" min="0" max="4" value={spicy} onChange={e => setSpicy(parseInt(e.target.value))} className="w-full mt-3" style={{ accentColor: primary }} />
          <div className="flex items-center justify-between mt-1">
            <span className="text-xs text-green-600">Mild</span>
            <span className="text-xs" style={{ color: primary }}>Hot</span>
          </div>
        </div>

        {/* Portion selector */}
        <div className="mt-6">
          <span className="font-semibold text-gray-800">Portion</span>
          <div className="flex items-center gap-4 mt-3">
            <button onClick={() => setPortion(p => Math.max(1, p - 1))} className="w-10 h-10 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: primary }} aria-label="decrease">
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-xl font-bold text-gray-900 w-10 text-center">{portion}</span>
            <button onClick={() => setPortion(p => p + 1)} className="w-10 h-10 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: primary }} aria-label="increase">
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action row */}
        <div className="flex items-center gap-3 mt-8">
          <div className="px-5 py-4 rounded-2xl text-white font-bold text-lg" style={{ backgroundColor: primary }}>
            {currency} {total.toFixed(2)}
          </div>
          <button
            onClick={() => {
              if (ordering || orderingDisabled) return;
              setOrdering(true);
              onOrder(item, portion);
              setTimeout(() => setOrdering(false), 500);
            }}
            disabled={ordering || orderingDisabled}
            className="flex-1 py-4 rounded-2xl text-white font-bold tracking-wide disabled:opacity-70"
            style={{ backgroundColor: '#332D2D' }}>
            {orderingDisabled ? 'ORDERING UNAVAILABLE' : ordering ? 'ADDING…' : 'ORDER NOW'}
          </button>
        </div>
      </div>
    </div>
  );
}