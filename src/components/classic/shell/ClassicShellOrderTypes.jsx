import React from 'react';

// Delivery / Pickup / Advance, shared by the shell-based Classic designs.
// Writes the SAME order state the checkout reads (orderForm.delivery_type and
// orderForm.is_scheduled) — no second source of truth.
const LABEL = { delivery: 'Delivery', pickup: 'Pickup', dine_in: 'Dine-in' };

export default function ClassicShellOrderTypes({ orderForm = {}, setOrderForm, profile }) {
  if (!setOrderForm) return null;

  const enabled = (profile?.vendor_order_types?.length ? profile.vendor_order_types : ['pickup', 'delivery'])
    .filter((t) => t === 'delivery' || t === 'pickup');
  const active = orderForm.delivery_type || enabled[0];
  const advance = orderForm.is_scheduled === true;
  const canAdvance = profile?.scheduled_orders_enabled !== false;

  const option = (on) => ({
    flex: 1,
    padding: '7px 0',
    borderRadius: 999,
    border: on ? '1px solid var(--brand)' : '1px solid transparent',
    backgroundColor: on ? 'var(--brand)' : 'transparent',
    color: on ? 'var(--on-brand)' : 'var(--c1-soft)',
    fontSize: 11.5,
    fontWeight: 800,
    whiteSpace: 'nowrap',
  });

  return (
    <div style={{ display: 'flex', gap: 3, padding: 3, backgroundColor: 'var(--c1-chip)', borderRadius: 999 }}>
      {enabled.map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={active === type}
          onClick={() => setOrderForm((p) => ({ ...p, delivery_type: type }))}
          style={option(active === type)}
        >
          {LABEL[type] || type}
        </button>
      ))}
      {canAdvance && (
        <button
          type="button"
          aria-pressed={advance}
          onClick={() => setOrderForm((p) => ({
            ...p,
            is_scheduled: !p.is_scheduled,
            scheduled_for: p.is_scheduled ? null : p.scheduled_for,
          }))}
          style={option(advance)}
        >
          Advance
        </button>
      )}
    </div>
  );
}