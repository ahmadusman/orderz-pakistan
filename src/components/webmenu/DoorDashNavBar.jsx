import React, { useState, useRef, useLayoutEffect, useEffect, useCallback } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * DoorDashNavBar — DoorDash-inspired flat full-width bottom navigation.
 *
 * Appearance-only skin: a full-width white bar (h-16, border-t) with a 3px
 * DoorDash Vermillion (#FF3008) indicator that liquid-slides to the active
 * item's wrapper (measured via refs). Draws the vendor's configured items
 * (or its legacy Home/Cart/Chat built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const ACCENT = '#FF3008';
const INK = '#2C2C2C';
const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
const SPRING = 'cubic-bezier(0.34, 1.8, 0.64, 1)';

export default function DoorDashNavBar({ items: itemsProp, active: controlledActive, defaultActive = 1, onNavigate, className = '', previewMode = false }) {
  const list = itemsProp?.length ? itemsProp : FALLBACK_ITEMS;
  const n = list.length;
  const [internal, setInternal] = useState(Math.min(defaultActive, n - 1));
  const activeIdx = Math.min(controlledActive ?? internal, n - 1);

  const barRef = useRef(null);
  const itemRefs = useRef([]);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  const setActive = (i) => {
    if (controlledActive == null) setInternal(i);
    onNavigate?.(list[i].key, i);
  };

  const measure = useCallback(() => {
    const el = itemRefs.current[activeIdx];
    const bar = barRef.current;
    if (el && bar) {
      setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
    }
  }, [activeIdx]);

  useLayoutEffect(() => { measure(); }, [measure]);
  useEffect(() => {
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [measure]);

  return (
    <div
      ref={barRef}
      className={`w-full bg-white border-t border-gray-100 flex items-center justify-around relative ${className}`}
      style={{
        height: 'calc(4rem + env(safe-area-inset-bottom, 0px))',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      {/* Liquid top indicator — matches active item wrapper */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: indicator.left,
          width: indicator.width,
          height: 3,
          backgroundColor: ACCENT,
          transition: `left 0.42s ${EASE}, width 0.42s ${EASE}`,
          zIndex: 2,
        }}
      />

      {list.map((it, i) => {
        const isActive = i === activeIdx;
        return (
          <div
            key={it.key}
            ref={(el) => { itemRefs.current[i] = el; }}
            className="flex items-center justify-center"
            style={{ flex: 1 }}
          >
            <button
              type="button"
              onClick={() => setActive(i)}
              aria-label={it.label}
              style={{ border: 'none', background: 'transparent', cursor: previewMode ? 'default' : 'pointer' }}
            >
              <BarNavIcon
                item={it}
                color={isActive ? ACCENT : INK}
                size={24}
                strokeWidth={isActive ? 2.2 : 1.8}
                style={{
                  transform: isActive ? 'scale(1.1)' : 'scale(1)',
                  transition: `color 0.3s ease, transform 0.3s ${SPRING}`,
                }}
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}