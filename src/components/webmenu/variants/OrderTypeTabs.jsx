import React from 'react';

// Order-type pill tabs + optional "Book a Table" button. Token-driven.
//
// Active tab = primary fill. Book a Table = accent, but only as a SOLID when it
// sits next to the active (primary) tab — otherwise rendered as an outline, so
// two solid primaries are never adjacent.
//
// Returns null when `style` is 'hidden' (the Midnight default), so the classic
// menu renders exactly as today.
export default function OrderTypeTabs({
  style,          // 'hidden' | 'pills'
  orderTypes,     // e.g. ['pickup','delivery']
  includeDineIn,  // bool
  activeType,     // 'pickup' | 'delivery' | 'schedule'
  onSelect,       // (type) => void
  bookATable,     // bool
  onBookATable,   // () => void
  scheduleEnabled, // bool — offer the third "Schedule" choice
  size = 'default', // 'default' | 'md' — 'md' is a smaller, fully-rounded pill
}) {
  if (!style || style === 'hidden') return null;

  const tabs = [];
  if (includeDineIn) tabs.push({ id: 'dine_in', label: 'Dine In' });
  (orderTypes || []).forEach((t) => {
    if (t === 'pickup') tabs.push({ id: 'pickup', label: 'Pickup' });
    else if (t === 'delivery') tabs.push({ id: 'delivery', label: 'Delivery' });
  });
  // Advance / scheduled orders — the same third choice the cart offers.
  if (scheduleEnabled) tabs.push({ id: 'schedule', label: 'Schedule' });
  if (tabs.length === 0) return null;

  const md = size === 'md';
  const basePill = {
    borderRadius: md ? '999px' : 'var(--of-radius-pill)',
    padding: md ? '6px 14px' : '8px 16px',
    fontWeight: 600,
    fontSize: md ? '13px' : 'var(--of-fs-body)',
    lineHeight: 1.2,
    cursor: 'pointer',
  };

  const pill = (active) => ({
    ...basePill,
    background: active ? 'var(--of-color-primary)' : 'var(--of-color-card)',
    color: active ? 'var(--of-color-on-primary)' : 'var(--of-color-body)',
    border: `1px solid ${active ? 'var(--of-color-primary)' : 'var(--of-color-border)'}`,
  });

  // Book a Table: solid accent ONLY when the immediately-preceding tab is the
  // active one; otherwise an outline. This guarantees no two adjacent solids
  // when the neighbour is inactive, and accent (≠ primary) avoids two adjacent
  // primaries when the neighbour is active.
  const lastTab = tabs[tabs.length - 1];
  const lastActive = lastTab && lastTab.id === activeType;
  const bookSolid = bookATable && lastActive;

  const bookStyle = {
    ...basePill,
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    background: bookSolid ? 'var(--of-color-accent)' : 'transparent',
    color: bookSolid ? 'var(--of-color-on-accent)' : 'var(--of-color-accent)',
    border: '1px solid var(--of-color-accent)',
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {tabs.map((t) => (
        <button key={t.id} type="button" style={pill(t.id === activeType)} onClick={() => onSelect(t.id)}>
          {t.label}
        </button>
      ))}
      {bookATable && (
        <button type="button" style={bookStyle} onClick={onBookATable}>
          Book a Table
        </button>
      )}
    </div>
  );
}