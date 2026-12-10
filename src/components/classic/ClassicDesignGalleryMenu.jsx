import React, { useState } from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { ItemPrice, AddButton } from './classicDesignParts';
import ClassicCategoryChips, { categorySectionId, scrollToCategory } from './shell/ClassicCategoryChips';

// Gallery — photography first: a category chip row on top, then a two-column
// grid of square photo tiles grouped by category, each with its price and its
// own add button.
export default function ClassicDesignGalleryMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <GalleryBody {...ctx} />} />;
}

function GalleryTile({ item, currency, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ cursor: 'pointer', minWidth: 0 }}
    >
      <div
        style={{
          position: 'relative',
          paddingTop: '100%',
          borderRadius: 14,
          overflow: 'hidden',
          backgroundColor: 'var(--c1-chip)',
        }}
      >
        {item.image_url ? (
          <img
            src={item.image_url}
            alt={item.name || ''}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <div
            style={{
              position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: 30,
            }}
          >
            🍽️
          </div>
        )}
      </div>
      <p
        style={{
          fontSize: 12.5,
          fontWeight: 700,
          color: 'var(--c1-ink)',
          lineHeight: 1.3,
          marginTop: 6,
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {item.name}
      </p>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 4 }}>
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
    </div>
  );
}

function GalleryBody({ sections, currency, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  const [selected, setSelected] = useState(null);
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;

  const activeId = sections.some((s) => s.cat.id === selected) ? selected : sections[0].cat.id;

  const handleSelect = (cat) => {
    setSelected(cat.id);
    scrollToCategory(cat.id);
  };

  return (
    <div>
      <ClassicCategoryChips sections={sections} activeId={activeId} onSelect={handleSelect} sticky={false} />

      <div style={{ padding: '0 16px 8px' }}>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <section id={categorySectionId(cat.id)} style={{ scrollMarginTop: 96 }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: 'var(--c1-ink)', padding: '4px 0 8px' }}>
                {cat.name}
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {items.map((item) => (
                  <GalleryTile
                    key={item.id}
                    item={item}
                    currency={currency}
                    disabled={disabled}
                    onOpen={onOpen}
                    onAdd={onAdd}
                  />
                ))}
              </div>
            </section>
            {i % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} />}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}