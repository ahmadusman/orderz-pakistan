import React, { useState } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * DeliverooNavBar — premium Deliveroo-inspired bottom navigation.
 *
 * Appearance-only skin: an edge-to-edge solid white bar flush to the bottom
 * with a faint top-border divider. The active tab morphs into Deliveroo's
 * Teal (#00CDBC) with a tiny teal dot anchored above it. Draws the vendor's
 * configured items (or its legacy Home/Cart/Chat built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const TEAL = '#00CDBC';
const CHARCOAL = '#434848';

export default function DeliverooNavBar({ items: itemsProp, active: controlledActive, defaultActive = 0, onNavigate, className = '', previewMode = false }) {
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
        height: '62px',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid #E8EBEB',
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
            className="flex flex-col items-center justify-center relative"
            style={{
              flex: 1,
              height: '100%',
              gap: '4px',
              border: 'none',
              background: 'transparent',
              cursor: previewMode ? 'default' : 'pointer',
            }}
          >
            {/* Micro teal dot indicator anchored above the active icon */}
            <span
              style={{
                position: 'absolute',
                top: '6px',
                width: '5px',
                height: '5px',
                borderRadius: '9999px',
                backgroundColor: isActive ? TEAL : 'transparent',
                transition: 'background-color 0.25s ease',
              }}
            />
            <BarNavIcon
              item={it}
              color={isActive ? TEAL : CHARCOAL}
              size={24}
              strokeWidth={isActive ? 2.3 : 1.8}
              style={{
                fill: isActive ? TEAL : 'none',
                transition: 'color 0.25s ease, fill 0.25s ease',
              }}
            />
            <span
              className="text-[10px] leading-none tracking-wide"
              style={{
                color: isActive ? TEAL : CHARCOAL,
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