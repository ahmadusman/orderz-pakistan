import React, { useState } from 'react';
import { Home, ShoppingCart, MessageCircle } from 'lucide-react';
import BarNavIcon from './BarNavIcon';

/**
 * PakistanNotchBar — "Liquid Notch" bottom navigation for the Pakistan Day theme.
 *
 * Appearance-only skin: a full-width white bar with curved top edges; the
 * active tab is marked by a seamless 'U'-shaped concave cutout filled with
 * dark green (#006400), the active icon white and elevated inside it. Draws
 * the vendor's configured items (or its legacy Home/Cart/Chat built-ins).
 */
const FALLBACK_ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'cart', label: 'Cart', Icon: ShoppingCart },
  { key: 'whatsapp', label: 'Chat', Icon: MessageCircle },
];

const GREEN = '#006400';
const INK = '#01411C';
const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
const NW = 78;   // notch width
const ND = 34;   // notch depth

export default function PakistanNotchBar({ items: itemsProp, active: controlledActive, defaultActive = 1, onNavigate, className = '', previewMode = false }) {
  const list = itemsProp?.length ? itemsProp : FALLBACK_ITEMS;
  const n = list.length;
  const [internal, setInternal] = useState(Math.min(defaultActive, n - 1));
  const active = Math.min(controlledActive ?? internal, n - 1);

  const setActive = (i) => {
    if (controlledActive == null) setInternal(i);
    onNavigate?.(list[i].key, i);
  };

  const notchLeft = `${((active + 0.5) / n) * 100}%`;

  return (
    <div className={`w-full ${className}`}>
      <div
        className="relative w-full bg-white border-t border-gray-100"
        style={{
          height: 'calc(64px + env(safe-area-inset-bottom, 0px))',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          boxShadow: '0 -4px 20px rgba(0,0,0,0.08)',
        }}
      >
        {/* ── Liquid green notch carved into the bar (slides to active tab) ── */}
        <div
          className="absolute top-0"
          style={{ left: notchLeft, width: NW, height: ND + 10, transform: 'translateX(-50%)', transition: `left 0.5s ${SPRING}`, pointerEvents: 'none', zIndex: 3 }}
        >
          <svg width={NW} height={ND + 10} viewBox={`0 0 ${NW} ${ND + 10}`} style={{ display: 'block', overflow: 'visible' }}>
            {/* Concave U cutout filled with rich dark green */}
            <path
              d={`M 0 0 L 0 ${ND * 0.42} C 0 ${ND + 6}, ${NW} ${ND + 6}, ${NW} ${ND * 0.42} L ${NW} 0 Z`}
              fill={GREEN}
              style={{ filter: 'drop-shadow(0 3px 5px rgba(0,80,0,0.4))' }}
            />
            {/* Soft inner rim highlight for depth */}
            <path d={`M 3 1.5 L ${NW - 3} 1.5`} stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" strokeLinecap="round" />
          </svg>

          {/* Elevated white active icon with diffuse white aura */}
          <span
            style={{
              position: 'absolute',
              left: '50%',
              top: ND * 0.5 - 15,
              transform: 'translateX(-50%)',
              transition: `top 0.4s ${SPRING}`,
            }}
          >
            <BarNavIcon
              item={list[active]}
              color="#FFFFFF"
              size={28}
              strokeWidth={2.2}
              style={{ filter: 'drop-shadow(0 0 5px rgba(255,255,255,0.95)) drop-shadow(0 2px 3px rgba(0,0,0,0.3))' }}
            />
          </span>
        </div>

        {/* ── Tab columns ── */}
        {list.map((it, i) => {
          const isActive = i === active;
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => setActive(i)}
              aria-label={it.label}
              className="flex flex-col items-center justify-center"
              style={{ width: `${100 / n}%`, height: '100%', border: 'none', background: 'transparent', cursor: previewMode ? 'default' : 'pointer', position: 'relative', zIndex: 2 }}
            >
              {isActive ? (
                <span style={{ width: 28, height: 28 }} />
              ) : (
                <BarNavIcon item={it} color={INK} size={24} strokeWidth={1.8} style={{ opacity: 0.85 }} />
              )}
              <span className="text-[10px] font-semibold mt-1" style={{ color: isActive ? GREEN : INK, opacity: isActive ? 0 : 0.7 }}>
                {it.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}