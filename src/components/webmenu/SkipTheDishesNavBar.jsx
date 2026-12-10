import React, { useState, useRef, useLayoutEffect, useEffect, useCallback } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * SkipTheDishesNavBar — premium SkipTheDishes-inspired bottom navigation.
 *
 * Appearance-only skin: a full-width solid white bar flush to the bottom with
 * a floating capsule pill (SkipTheDishes Orange #FF5A00) that springs behind
 * the active icon; the active icon swaps to pure white. Draws the vendor's
 * configured items (or its legacy Home/Cart/Chat built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const ORANGE = '#FF5A00';
const SLATE = '#2D3138';
const WHITE = '#FFFFFF';
const SPRING = 'cubic-bezier(0.175, 0.885, 0.32, 1.275)';
const PILL_W = 52;   // capsule width
const PILL_H = 34;   // capsule height

export default function SkipTheDishesNavBar({ items: itemsProp, active: controlledActive, defaultActive = 1, onNavigate, className = '', previewMode = false }) {
  const list = itemsProp?.length ? itemsProp : FALLBACK_ITEMS;
  const n = list.length;
  const [internal, setInternal] = useState(Math.min(defaultActive, n - 1));
  const activeIdx = Math.min(controlledActive ?? internal, n - 1);

  const barRef = useRef(null);
  const iconRefs = useRef([]);
  const [pill, setPill] = useState({ left: 0, top: 0 });

  const setActive = (i) => {
    if (controlledActive == null) setInternal(i);
    onNavigate?.(list[i].key, i);
  };

  const measure = useCallback(() => {
    const el = iconRefs.current[activeIdx];
    const bar = barRef.current;
    if (el && bar) {
      const cx = el.offsetLeft + el.offsetWidth / 2;
      const cy = el.offsetTop + el.offsetHeight / 2;
      setPill({ left: cx - PILL_W / 2, top: cy - PILL_H / 2 });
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
      className={`w-full bg-white flex items-center justify-around relative ${className}`}
      style={{
        height: 'calc(4rem + env(safe-area-inset-bottom, 0px))',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        borderTop: '1px solid #E5E7EB',
        boxShadow: '0 -2px 12px rgba(0,0,0,0.06)',
      }}
    >
      {/* ── Floating orange capsule pill (slides to active tab) ── */}
      <div
        style={{
          position: 'absolute',
          left: pill.left,
          top: pill.top,
          width: PILL_W,
          height: PILL_H,
          borderRadius: 9999,
          backgroundColor: ORANGE,
          transition: `left 0.45s ${SPRING}, top 0.3s ease`,
          zIndex: 1,
          pointerEvents: 'none',
          boxShadow: '0 4px 10px rgba(255,90,0,0.28)',
        }}
      />

      {/* ── Tab columns ── */}
      {list.map((it, i) => {
        const isActive = i === activeIdx;
        return (
          <div
            key={it.key}
            className="flex flex-col items-center justify-center"
            style={{ flex: 1, height: '100%' }}
          >
            <button
              ref={(el) => { iconRefs.current[i] = el; }}
              type="button"
              onClick={() => setActive(i)}
              aria-label={it.label}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: previewMode ? 'default' : 'pointer',
                position: 'relative',
                zIndex: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: PILL_W,
                height: PILL_H,
              }}
            >
              <BarNavIcon
                item={it}
                color={isActive ? WHITE : SLATE}
                size={24}
                strokeWidth={isActive ? 2.2 : 1.8}
                style={{
                  fill: isActive ? WHITE : 'none',
                  transition: `color 0.25s ease, fill 0.25s ease`,
                }}
              />
            </button>
            <span
              className="text-[10px] leading-tight mt-1"
              style={{
                color: SLATE,
                fontWeight: isActive ? 700 : 500,
                transition: 'font-weight 0.25s ease',
                letterSpacing: 0.4,
              }}
            >
              {it.label.toUpperCase()}
            </span>
          </div>
        );
      })}
    </div>
  );
}