import React, { useState } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * FoodpandaNotchBar — Foodpanda-themed floating bottom navigation.
 *
 * Appearance-only skin: a floating dark-charcoal (#121214) rounded-full pill.
 * The active tab is marked by a liquid magenta (#D70F64) badge that springs
 * horizontally between tabs and rises slightly past the top edge. Draws the
 * vendor's configured items (or its legacy Home/Cart/Chat built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const BADGE_D = 54;
// Springy, overshooting easing for the liquid slide.
const SPRING = 'cubic-bezier(0.34, 1.8, 0.64, 1)';

export default function FoodpandaNotchBar({ items: itemsProp, active: controlledActive, defaultActive = 1, onNavigate, className = '', previewMode = false }) {
  const list = itemsProp?.length ? itemsProp : FALLBACK_ITEMS;
  const n = list.length;
  const [internal, setInternal] = useState(Math.min(defaultActive, n - 1));
  const active = Math.min(controlledActive ?? internal, n - 1);

  const setActive = (i) => {
    if (controlledActive == null) setInternal(i);
    onNavigate?.(list[i].key, i);
  };

  // Badge center sits at the middle of the active slot (accounting for px-8 padding).
  const activeCenter = `calc(2rem + (100% - 4rem) * ${(active + 0.5) / n})`;

  return (
    <div className={`w-full flex justify-center ${className}`}>
      <div
        className="relative w-full max-w-md rounded-full shadow-2xl"
        style={{ height: 64, backgroundColor: '#121214' }}
      >
        {/* Icon slots */}
        <div className="absolute inset-0 flex items-center justify-between px-8">
          {list.map((it, i) => {
            const isActive = i === active;
            return (
              <button
                key={it.key}
                type="button"
                onClick={() => setActive(i)}
                aria-label={it.label}
                className="relative z-10 flex flex-1 items-center justify-center"
                style={{ border: 'none', background: 'transparent', cursor: previewMode ? 'default' : 'pointer' }}
              >
                <BarNavIcon
                  item={it}
                  color="#FFFFFF"
                  size={24}
                  style={{ opacity: isActive ? 0 : 0.55, transition: 'opacity 0.3s ease' }}
                />
              </button>
            );
          })}
        </div>

        {/* Liquid active magenta badge — rises slightly past the top edge */}
        <div
          className="absolute rounded-full flex items-center justify-center"
          style={{
            width: BADGE_D,
            height: BADGE_D,
            backgroundColor: '#D70F64',
            top: -9,
            left: activeCenter,
            transform: 'translateX(-50%)',
            transition: `left 0.5s ${SPRING}`,
            boxShadow: '0 8px 20px rgba(215,15,100,0.55), 0 0 14px rgba(215,15,100,0.4)',
            zIndex: 5,
          }}
        >
          <BarNavIcon item={list[active]} color="#FFFFFF" size={24} />
        </div>
      </div>
    </div>
  );
}