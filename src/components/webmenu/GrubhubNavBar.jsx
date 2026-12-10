import React, { useState } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * GrubhubNavBar — premium Grubhub-inspired bottom navigation.
 *
 * Appearance-only skin: an edge-to-edge solid white bar flush to the bottom
 * with a soft top-border divider. The active tab morphs into Grubhub's
 * Crimson Red (#FF0016) with a rapid micro-elastic bounce. Draws the vendor's
 * configured items (or its legacy Home/Cart/Chat built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const CRIMSON = '#FF0016';
const CHARCOAL = '#2A2C30';

export default function GrubhubNavBar({ items: itemsProp, active: controlledActive, defaultActive = 0, onNavigate, className = '', previewMode = false }) {
  const list = itemsProp?.length ? itemsProp : FALLBACK_ITEMS;
  const n = list.length;
  const [internal, setInternal] = useState(Math.min(defaultActive, n - 1));
  const activeIdx = Math.min(controlledActive ?? internal, n - 1);

  const setActive = (i) => {
    if (controlledActive == null) setInternal(i);
    onNavigate?.(list[i].key, i);
  };

  return (
    <>
      <style>{`
        @keyframes grubhub-bounce {
          0% { transform: scale(1); }
          45% { transform: scale(1.15); }
          100% { transform: scale(1.05); }
        }
      `}</style>
      <div
        className={`w-full flex items-center justify-around relative ${className}`}
        style={{
          height: '62px',
          backgroundColor: '#FFFFFF',
          borderTop: '1px solid #F3F3F3',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {list.map((it, i) => {
          const isActive = i === activeIdx;
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => setActive(i)}
              aria-label={it.label}
              className="flex flex-col items-center justify-center"
              style={{
                flex: 1,
                height: '100%',
                gap: '4px',
                border: 'none',
                background: 'transparent',
                cursor: previewMode ? 'default' : 'pointer',
              }}
            >
              <BarNavIcon
                item={it}
                color={isActive ? CRIMSON : CHARCOAL}
                size={24}
                strokeWidth={isActive ? 2.4 : 1.8}
                style={{
                  fill: isActive ? CRIMSON : 'none',
                  transform: isActive ? 'scale(1.05)' : 'scale(1)',
                  animation: isActive ? 'grubhub-bounce 0.4s ease-out' : 'none',
                  transition: 'color 0.2s ease, fill 0.2s ease',
                }}
              />
              <span
                className="text-[10px] leading-none tracking-wide"
                style={{
                  color: isActive ? CRIMSON : CHARCOAL,
                  fontWeight: isActive ? 700 : 600,
                  transition: 'color 0.2s ease',
                }}
              >
                {it.label.toUpperCase()}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}