import React, { useState, useId } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * NotchNavBar — dark floating bottom navigation with a morphing U-shaped notch.
 *
 * Appearance-only skin: draws whatever items it is given (vendor-configured
 * library icons, uploaded logos, or its own legacy Home/Cart/Chat built-ins),
 * with the notch chrome, gradient and animations unchanged.
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const BAR_H = 62;
const NOTCH_R = 27;
const FLOAT_D = 54;

export default function NotchNavBar({ items: itemsProp, active: controlledActive, defaultActive = 1, onNavigate, className = '' }) {
  const list = itemsProp?.length ? itemsProp : FALLBACK_ITEMS;
  const n = list.length;
  const BAR_W = Math.max(248, n * 78);
  const ITEM_W = BAR_W / n;
  const [internal, setInternal] = useState(Math.min(defaultActive, n - 1));
  const active = Math.min(controlledActive ?? internal, n - 1);
  const maskId = useId().replace(/:/g, '');

  const setActive = (i) => {
    if (controlledActive == null) setInternal(i);
    onNavigate?.(list[i].key, i);
  };

  const notchX = ITEM_W * active + ITEM_W / 2;

  return (
    <div className={`flex justify-center ${className}`}>
      <div className="relative" style={{ width: BAR_W, height: BAR_H + 28 }}>
        {/* Dark bar with carved U-notch (SVG mask morph) */}
        <svg
          width={BAR_W}
          height={BAR_H}
          viewBox={`0 0 ${BAR_W} ${BAR_H}`}
          style={{ position: 'absolute', top: 28, left: 0, filter: 'drop-shadow(0 10px 22px rgba(0,0,0,0.35))' }}
        >
          <defs>
            <mask id={`notch-${maskId}`}>
              <rect x="0" y="0" width={BAR_W} height={BAR_H} rx={BAR_H / 2} ry={BAR_H / 2} fill="white" />
              <circle
                cx="0"
                cy="0"
                r={NOTCH_R}
                fill="black"
                style={{ transform: `translateX(${notchX}px)`, transition: 'transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
              />
            </mask>
          </defs>
          <rect x="0" y="0" width={BAR_W} height={BAR_H} rx={BAR_H / 2} ry={BAR_H / 2} fill="#1C1C1E" mask={`url(#notch-${maskId})`} />
        </svg>

        {/* Active floating gradient icon */}
        <button
          type="button"
          onClick={() => setActive(active)}
          aria-label={list[active]?.label}
          className="absolute flex items-center justify-center rounded-full"
          style={{
            width: FLOAT_D,
            height: FLOAT_D,
            left: notchX - FLOAT_D / 2,
            top: 6,
            background: 'linear-gradient(135deg, #3B82F6 0%, #8B5CF6 100%)',
            boxShadow: '0 6px 18px rgba(99,102,241,0.55), 0 0 0 5px #1C1C1E',
            transition: 'left 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <BarNavIcon item={list[active]} color="#FFFFFF" size={24} />
        </button>

        {/* Inactive flat icons inside the bar */}
        {list.map((it, i) => {
          if (i === active) return null;
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => setActive(i)}
              aria-label={it.label}
              className="absolute flex items-center justify-center"
              style={{
                width: 40,
                height: 40,
                left: ITEM_W * i + ITEM_W / 2 - 20,
                top: 34,
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <BarNavIcon item={it} color="rgba(255,255,255,0.7)" size={20} />
            </button>
          );
        })}
      </div>
    </div>
  );
}