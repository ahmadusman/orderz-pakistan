import React, { useState } from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { ItemPhoto, ItemPrice, AddButton } from './classicDesignParts';
import ClassicCategoryChips, { categorySectionId, scrollToCategory } from './shell/ClassicCategoryChips';

// Compact — the densest read of the menu: sticky category chips on top, then
// small uppercase category headers and tight rows (small thumb, one-line
// description). Built for speed of scanning, not for photography.
export default function ClassicDesignCompactMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <CompactBody {...ctx} />} />;
}

function CompactRow({ item, currency, design, disabled, onOpen, onAdd }) {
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
        padding: '8px 0',
        borderBottom: '1px solid #f4f5f7',
        cursor: 'pointer',
      }}
    >
      <ItemPhoto item={item} size={36} radius={9} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.25 }}>
          {item.name}
        </p>
        {design?.show_item_description !== false && item.description && (
          <p
            style={{
              fontSize: 10.5,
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
      </div>
      <ItemPrice item={item} currency={currency} size={12} />
      <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
        <AddButton
          size={26}
          disabled={disabled}
          onClick={() => onAdd?.(item)}
          label={`Add ${item.name || 'item'} to cart`}
        />
      </span>
    </div>
  );
}

function CompactBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  const [selected, setSelected] = useState(null);
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;

  const activeId = sections.some((s) => s.cat.id === selected) ? selected : sections[0].cat.id;

  const handleSelect = (cat) => {
    setSelected(cat.id);
    scrollToCategory(cat.id);
  };

  return (
    <div>
      <ClassicCategoryChips sections={sections} activeId={activeId} onSelect={handleSelect} />

      <div style={{ padding: '0 16px 8px' }}>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <section id={categorySectionId(cat.id)} style={{ scrollMarginTop: 104 }}>
              <h2
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  letterSpacing: 1.1,
                  textTransform: 'uppercase',
                  color: 'var(--c1-soft)',
                  padding: '14px 0 4px',
                }}
              >
                {cat.name}
              </h2>
              {items.map((item) => (
                <CompactRow
                  key={item.id}
                  item={item}
                  currency={currency}
                  design={design}
                  disabled={disabled}
                  onOpen={onOpen}
                  onAdd={onAdd}
                />
              ))}
            </section>
            {i % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} />}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}