import React from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { displayPrice, formatMoney, isDiscounted } from './classicDesignParts';

// Menu Card — the fine-dining printed menu: a centred serif heading, a centred
// divider per section, and each dish as "name ……… price" with a dotted leader.
// No photography; the only control is a small outline Add.
const SERIF = "Georgia, 'Times New Roman', Times, serif";

export default function ClassicDesignMenuCardMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <MenuCardBody {...ctx} />} />;
}

function SectionDivider({ title }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '22px 22px 10px' }}>
      <span style={{ flex: 1, height: 1, backgroundColor: '#dfdacf' }} />
      <span
        style={{
          fontFamily: SERIF, fontSize: 12.5, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase',
          color: 'var(--brand)', whiteSpace: 'nowrap',
        }}
      >
        {title}
      </span>
      <span style={{ flex: 1, height: 1, backgroundColor: '#dfdacf' }} />
    </div>
  );
}

function OutlineAdd({ onClick, disabled, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      style={{
        flexShrink: 0,
        fontFamily: SERIF,
        fontSize: 10.5,
        fontWeight: 700,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: disabled ? '#b6b0a4' : 'var(--brand)',
        backgroundColor: 'transparent',
        border: `1px solid ${disabled ? '#ddd8cd' : 'var(--brand)'}`,
        borderRadius: 999,
        padding: '3px 10px',
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      Add
    </button>
  );
}

function MenuLine({ item, currency, design, disabled, onOpen, onAdd }) {
  const price = displayPrice(item);
  const discounted = isDiscounted(item) && price < (Number(item.base_price) || 0);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ padding: '9px 22px 10px', cursor: 'pointer' }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
        <span style={{ fontFamily: SERIF, fontSize: 14, fontWeight: 700, color: 'var(--c1-ink)' }}>
          {item.name}
        </span>
        <span
          aria-hidden="true"
          style={{ flex: 1, minWidth: 14, borderBottom: '1px dotted #c9c3b6', transform: 'translateY(-4px)' }}
        />
        <span style={{ fontFamily: SERIF, fontSize: 13.5, fontWeight: 700, color: 'var(--c1-ink)', whiteSpace: 'nowrap' }}>
          {formatMoney(currency, price)}
          {discounted && (
            <span style={{ fontSize: 11, color: 'var(--c1-soft)', textDecoration: 'line-through', marginLeft: 5 }}>
              {formatMoney(currency, item.base_price)}
            </span>
          )}
        </span>
        <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex', alignSelf: 'center' }}>
          <OutlineAdd
            disabled={disabled}
            onClick={() => onAdd?.(item)}
            label={`Add ${item.name || 'item'} to cart`}
          />
        </span>
      </div>
      {design?.show_item_description !== false && item.description && (
        <p
          style={{
            fontFamily: SERIF, fontSize: 11.5, fontStyle: 'italic', color: 'var(--c1-soft)', marginTop: 3,
            paddingRight: 54, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}
        >
          {item.description}
        </p>
      )}
    </div>
  );
}

function MenuCardBody({ sections, storeName, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;

  return (
    <div style={{ paddingBottom: 14 }}>
      <header style={{ textAlign: 'center', padding: '24px 22px 6px' }}>
        <p style={{ fontFamily: SERIF, fontSize: 10, fontWeight: 700, letterSpacing: 3.4, textTransform: 'uppercase', color: 'var(--c1-soft)' }}>
          Our Menu
        </p>
        <h1 style={{ fontFamily: SERIF, fontSize: 25, fontWeight: 700, letterSpacing: 0.4, color: 'var(--c1-ink)', marginTop: 5 }}>
          {storeName}
        </h1>
        <p style={{ fontFamily: SERIF, fontSize: 11.5, fontStyle: 'italic', color: 'var(--c1-soft)', marginTop: 5 }}>
          {design?.show_store_description !== false && design?.description
            ? design.description
            : 'Freshly prepared, served with care'}
        </p>
      </header>

      {sections.map(({ cat, items }, si) => (
        <React.Fragment key={cat.id}>
          <section>
            <SectionDivider title={cat.name} />
            {cat.description && (
              <p style={{ fontFamily: SERIF, fontSize: 11.5, fontStyle: 'italic', color: 'var(--c1-soft)', textAlign: 'center', padding: '0 28px 6px' }}>
                {cat.description}
              </p>
            )}
            {items.map((item) => (
              <MenuLine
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
          {si % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(si / 2)} />}
        </React.Fragment>
      ))}

      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 22 }}>
        <span style={{ width: 40, height: 1, backgroundColor: '#dfdacf' }} />
      </div>
    </div>
  );
}