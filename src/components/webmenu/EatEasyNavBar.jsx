import React, { useState } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * EatEasyNavBar — premium EatEasy-inspired bottom navigation.
 *
 * Appearance-only skin: an edge-to-edge solid white bar flush to the bottom
 * with a subtle top-border divider. The signature 3px active line (#FF6F00)
 * slides along the top edge to the selected tab. Draws the vendor's
 * configured items (or its legacy Home/Cart/Chat built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const ORANGE = '#FF6F00';
const GRAY = '#666666';
const SLIDER_WIDTH = 24; // matches icon width

export default function EatEasyNavBar({ items: itemsProp, active: controlledActive, defaultActive = 0, onNavigate, className = '', previewMode = false }) {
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
        @keyframes eateasy-pop {
          0% { transform: scale(1); }
          45% { transform: scale(1.12); }
          100% { transform: scale(1); }
        }
      `}</style>
      <div
        className={`w-full flex items-center justify-around relative ${className}`}
        style={{
          height: '62px',
          backgroundColor: '#FFFFFF',
          borderTop: '1px solid #EAEAEA',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Top-border active line slider */}
        <div
          style={{
            position: 'absolute',
            top: '-1px',
            left: `${(activeIdx + 0.5) * (100 / n)}%`,
            width: `${SLIDER_WIDTH}px`,
            height: '3px',
            backgroundColor: ORANGE,
            borderRadius: '0 0 9999px 9999px',
            transform: 'translateX(-50%)',
            transition: 'left 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            zIndex: 2,
          }}
        />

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
                color={isActive ? ORANGE : GRAY}
                size={24}
                strokeWidth={isActive ? 2.3 : 1.8}
                style={{
                  fill: isActive ? ORANGE : 'none',
                  animation: isActive ? 'eateasy-pop 0.35s ease-out' : 'none',
                  transition: 'color 0.25s ease, fill 0.25s ease',
                }}
              />
              <span
                className="text-[10px] leading-none tracking-wide"
                style={{
                  color: isActive ? ORANGE : GRAY,
                  fontWeight: isActive ? 500 : 400,
                  transition: 'color 0.25s ease',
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