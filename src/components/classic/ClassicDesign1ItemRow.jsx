import React from 'react';
import {
  AddButton, ItemPhoto, ItemPrice, ItemTags, needsOptions,
} from './classicDesignParts';

// Classic Design 1 — one menu row in the category sections: 72px photo thumb,
// name, two-line description, price, HALAL/VEGE tags and Add +.

export default function ClassicDesign1ItemRow({ item, currency, design, onOpen, onAdd, disabled = false }) {
  return (
    <div className="flex items-start gap-3" style={{ padding: '12px 0', borderBottom: '1px solid #f1f2f4' }}>
      <button
        type="button"
        onClick={() => onOpen(item)}
        aria-label={item.name}
        style={{ border: 'none', padding: 0, background: 'none' }}
      >
        <ItemPhoto item={item} size={72} radius={14} />
      </button>

      <div className="min-w-0 flex-1">
        <p style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3 }}>
          {item.name}
        </p>
        {design?.show_item_description !== false && item.description && (
          <p
            style={{
              fontSize: 11, color: 'var(--c1-soft)', lineHeight: 1.45, marginTop: 2,
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}
          >
            {item.description}
          </p>
        )}
        <ItemTags item={item} design={design} />
        <div style={{ marginTop: 4 }}>
          <ItemPrice item={item} currency={currency} size={13} />
        </div>
      </div>

      <div className="flex flex-col items-end justify-end" style={{ alignSelf: 'stretch' }}>
        {item.is_available === false ? (
          <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--c1-soft)' }}>Unavailable</span>
        ) : (
          <AddButton
            onClick={() => (needsOptions(item) ? onOpen(item) : onAdd(item))}
            disabled={disabled}
            label={`Add ${item.name} to cart`}
          />
        )}
      </div>
    </div>
  );
}