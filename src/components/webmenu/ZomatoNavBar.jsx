import React, { useState } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * ZomatoNavBar — high-usability Zomato-inspired bottom navigation.
 *
 * Appearance-only skin: a full-width white bar flush to the bottom with a
 * hairline top border. Inactive tabs render a soft slate-gray outline icon;
 * the active icon scales up and morphs to Zomato Red (#E23744) while its text
 * label slides/fades into view. Draws the vendor's configured items (or its
 * legacy Home/Cart/Chat built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const RED = '#E23744';
const GRAY = '#666666';
const DURATION = '200ms';

export default function ZomatoNavBar({ items: itemsProp, active: controlledActive, defaultActive = 1, onNavigate, className = '', previewMode = false }) {
  const list = itemsProp?.length ? itemsProp : FALLBACK_ITEMS;
  const n = list.length;
  const [internal, setInternal] = useState(Math.min(defaultActive, n - 1));
  const active = Math.min(controlledActive ?? internal, n - 1);

  const setActive = (i) => {
    if (controlledActive == null) setInternal(i);
    onNavigate?.(list[i].key, i);
  };

  return (
    <div
      className={`w-full bottom-0 bg-white border-t border-gray-100 flex items-center justify-around ${className}`}
      style={{
        height: 'calc(4rem + env(safe-area-inset-bottom, 0px))',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      {list.map((it, i) => {
        const isActive = i === active;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => setActive(i)}
            aria-label={it.label}
            className="flex flex-col items-center justify-center"
            style={{ border: 'none', background: 'transparent', cursor: previewMode ? 'default' : 'pointer' }}
          >
            <BarNavIcon
              item={it}
              color={isActive ? RED : GRAY}
              size={24}
              strokeWidth={isActive ? 2 : 1.7}
              style={{
                fill: isActive ? RED : 'none',
                transform: isActive ? 'scale(1.1)' : 'scale(1)',
                transition: `color ${DURATION} ease, fill ${DURATION} ease, transform ${DURATION} ease`,
              }}
            />
            <span
              className="text-[10px] font-semibold leading-tight"
              style={{
                color: RED,
                marginTop: 2,
                opacity: isActive ? 1 : 0,
                transform: isActive ? 'translateY(0) scale(1)' : 'translateY(8px) scale(0.95)',
                transition: `opacity ${DURATION} ease, transform ${DURATION} ease`,
              }}
            >
              {it.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}