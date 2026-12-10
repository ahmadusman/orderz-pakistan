import React from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { ItemPhoto, ItemPrice, AddButton } from './classicDesignParts';

// Spotlight — every category opens with a full-width photo band (the category
// image, or the brand gradient when it has none) and its name set large over
// the bottom-left corner; its dishes follow as large rows.
export default function ClassicDesignSpotlightMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <SpotlightBody {...ctx} />} />;
}

function SpotlightBand({ category }) {
  return (
    <div
      style={{
        position: 'relative',
        height: 132,
        overflow: 'hidden',
        background: 'linear-gradient(135deg, var(--brand), var(--brand-2))',
      }}
    >
      {category.image_url && (
        <img
          src={category.image_url}
          alt=""
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to top, rgba(0,0,0,0.66) 0%, rgba(0,0,0,0.18) 58%, transparent 100%)',
        }}
      />
      <h2
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: 12,
          color: '#fff',
          fontSize: 20,
          fontWeight: 800,
          lineHeight: 1.15,
          letterSpacing: -0.2,
          textShadow: '0 1px 8px rgba(0,0,0,0.4)',
        }}
      >
        {category.name}
      </h2>
    </div>
  );
}

function SpotlightRow({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 0',
        borderBottom: '1px solid #f2f3f5',
        cursor: 'pointer',
      }}
    >
      <ItemPhoto item={item} size={56} radius={14} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3 }}>
          {item.name}
        </p>
        {design?.show_item_description !== false && item.description && (
          <p
            style={{
              fontSize: 11.5,
              color: 'var(--c1-soft)',
              marginTop: 2,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {item.description}
          </p>
        )}
        <div style={{ marginTop: 4 }}>
          <ItemPrice item={item} currency={currency} size={13} />
        </div>
      </div>
      <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
        <AddButton
          size={30}
          disabled={disabled}
          onClick={() => onAdd?.(item)}
          label={`Add ${item.name || 'item'} to cart`}
        />
      </span>
    </div>
  );
}

function SpotlightBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;

  return (
    <div style={{ paddingTop: 6 }}>
      {sections.map(({ cat, items }, i) => (
        <React.Fragment key={cat.id}>
          <section>
            <SpotlightBand category={cat} />
            <div style={{ padding: '0 16px' }}>
              {items.map((item) => (
                <SpotlightRow
                  key={item.id}
                  item={item}
                  currency={currency}
                  design={design}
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
  );
}