import React, { useState } from 'react';
import {
  UtensilsCrossed, Pizza, Beef, Salad, Coffee, Cake, Fish, Soup, Sandwich, Cookie, Wine, Croissant,
} from 'lucide-react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { ItemPhoto, ItemPrice, AddButton } from './classicDesignParts';

// Rail — a two-pane menu: a narrow category rail pinned on the left (icon +
// label, the active one in the brand colour with a left accent border) and the
// selected category's dishes scrolling on the right.
export default function ClassicDesignRailMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <RailBody {...ctx} />} />;
}

// Purely decorative category glyphs, cycled by position so a menu without
// icons still reads as a rail of distinct sections.
const CATEGORY_ICONS = [
  UtensilsCrossed, Pizza, Beef, Salad, Coffee, Cake, Fish, Soup, Sandwich, Cookie, Wine, Croissant,
];

function RailRow({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 0',
        borderBottom: '1px solid #f2f3f5',
        cursor: 'pointer',
      }}
    >
      <ItemPhoto item={item} size={44} radius={11} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3 }}>
          {item.name}
        </p>
        {design?.show_item_description !== false && item.description && (
          <p
            style={{
              fontSize: 11,
              color: 'var(--c1-soft)',
              marginTop: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {item.description}
          </p>
        )}
        <div style={{ marginTop: 3 }}>
          <ItemPrice item={item} currency={currency} size={12} />
        </div>
      </div>
      <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
        <AddButton
          size={28}
          disabled={disabled}
          onClick={() => onAdd?.(item)}
          label={`Add ${item.name || 'item'} to cart`}
        />
      </span>
    </div>
  );
}

function RailBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  const [selected, setSelected] = useState(null);
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;

  const activeIndex = Math.max(0, sections.findIndex((s) => s.cat.id === selected));
  const active = sections[activeIndex];

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start' }}>
      <aside
        className="c1-noscroll"
        aria-label="Menu categories"
        style={{
          width: 94,
          flexShrink: 0,
          position: 'sticky',
          top: 56,
          maxHeight: 'calc(100vh - 150px)',
          overflowY: 'auto',
          borderRight: '1px solid #eef0f3',
          paddingTop: 2,
        }}
      >
        {sections.map(({ cat }, i) => {
          const Icon = CATEGORY_ICONS[i % CATEGORY_ICONS.length];
          const isActive = cat.id === active.cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setSelected(cat.id)}
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                padding: '11px 6px',
                border: 'none',
                borderLeft: `3px solid ${isActive ? 'var(--brand)' : 'transparent'}`,
                backgroundColor: isActive ? 'var(--c1-chip)' : 'transparent',
                color: isActive ? 'var(--brand)' : 'var(--c1-soft)',
                fontFamily: 'inherit',
                cursor: 'pointer',
              }}
            >
              <Icon size={18} strokeWidth={2.2} />
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  textAlign: 'center',
                  color: isActive ? 'var(--brand)' : 'var(--c1-ink)',
                }}
              >
                {cat.name}
              </span>
            </button>
          );
        })}
      </aside>

      <div style={{ flex: 1, minWidth: 0, padding: '0 16px' }}>
        <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--c1-ink)', padding: '10px 0 2px' }}>
          {active.cat.name}
        </h2>
        {active.cat.description && (
          <p style={{ fontSize: 11, color: 'var(--c1-soft)', paddingBottom: 4 }}>{active.cat.description}</p>
        )}
        {active.items.map((item) => (
          <RailRow
            key={item.id}
            item={item}
            currency={currency}
            design={design}
            disabled={disabled}
            onOpen={onOpen}
            onAdd={onAdd}
          />
        ))}
        <ClassicBanner banners={menuBanners} index={activeIndex} padded={false} />
      </div>
    </div>
  );
}