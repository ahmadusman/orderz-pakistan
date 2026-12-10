import React, { useState } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * TalabatNavBar — premium Talabat-inspired bottom navigation.
 *
 * Appearance-only skin: an edge-to-edge solid white bar flush to the bottom
 * with a subtle top-border drop shadow. The active tab triggers a floating
 * dome filled with Talabat's Orange-Coral (#FF6000) pushing up past the top
 * edge. Draws the vendor's configured items (or its legacy Home/Cart/Chat
 * built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const ORANGE_CORAL = '#FF6000';
const GRAY = '#7E7E7E';

export default function TalabatNavBar({ items: itemsProp, active: controlledActive, defaultActive = 0, onNavigate, className = '', previewMode = false }) {
  const list = itemsProp?.length ? itemsProp : FALLBACK_ITEMS;
  const n = list.length;
  const [internal, setInternal] = useState(Math.min(defaultActive, n - 1));
  const activeIdx = Math.min(controlledActive ?? internal, n - 1);

  const setActive = (i) => {
    if (controlledActive == null) setInternal(i);
    onNavigate?.(list[i].key, i);
  };

  return (
    <div
      className={`w-full flex items-center justify-around relative ${className}`}
      style={{
        height: '64px',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid #F0F0F0',
        boxShadow: '0 -2px 10px rgba(0,0,0,0.06)',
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
            className="flex flex-col items-center justify-end relative"
            style={{
              flex: 1,
              height: '100%',
              gap: '2px',
              border: 'none',
              background: 'transparent',
              cursor: previewMode ? 'default' : 'pointer',
            }}
          >
            {/* Icon slot (kept stable so the label row stays anchored) */}
            <div style={{ height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {!isActive && (
                <BarNavIcon item={it} color={GRAY} size={24} strokeWidth={1.8} style={{ fill: 'none' }} />
              )}
            </div>

            {/* Floating dome for the active tab */}
            {isActive && (
              <div
                style={{
                  position: 'absolute',
                  top: '0',
                  left: '50%',
                  transform: 'translate(-50%, -18px)',
                  width: '48px',
                  height: '48px',
                  borderRadius: '9999px',
                  backgroundColor: ORANGE_CORAL,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 6px 14px rgba(255,96,0,0.35)',
                  transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                  zIndex: 2,
                }}
              >
                <BarNavIcon
                  item={it}
                  color="#FFFFFF"
                  size={24}
                  strokeWidth={2.2}
                  style={{
                    fill: '#FFFFFF',
                    transform: 'scale(1.1)',
                    transition: 'color 0.3s ease, fill 0.3s ease, transform 0.3s ease',
                  }}
                />
              </div>
            )}

            <span
              className="text-[10px] leading-none tracking-wide"
              style={{
                color: isActive ? ORANGE_CORAL : GRAY,
                fontWeight: isActive ? 700 : 500,
                transition: 'color 0.25s ease',
              }}
            >
              {it.label.toUpperCase()}
            </span>
          </button>
        );
      })}
    </div>
  );
}