import React, { useState } from 'react';
import { modifiersOf } from '@/lib/panelVisibility';

// COLUMN 1 — ORDER. Items with their modifiers as a wrapped list under the
// line (12px muted, clamped to two lines, "+N more" reveals the rest), then
// the totals block. Name, quantity and line price stay on one line.
const MODIFIERS_COLLAPSED = 4;

export default function OrderColumn({ order, currency, total }) {
  const items = order?.items || [];
  return (
    <section className="vd-card h-full p-4">
      <h4 className="vd-h3 mb-3">Order</h4>
      <div className="space-y-2">
        {items.map((it, idx) => (
          <ItemLine key={idx} item={it} currency={currency} />
        ))}
      </div>
      <div className="mt-3 space-y-1 border-t border-vd-divider pt-3 text-sm">
        <MoneyRow label="Subtotal" value={order?.subtotal} currency={currency} />
        {Number(order?.delivery_fee) > 0 && <MoneyRow label="Delivery fee" value={order.delivery_fee} currency={currency} />}
        {Number(order?.packaging_fee) > 0 && <MoneyRow label="Packaging" value={order.packaging_fee} currency={currency} />}
        {Number(order?.tax_amount) > 0 && <MoneyRow label="Tax" value={order.tax_amount} currency={currency} />}
        {Number(order?.discount_amount) > 0 && (
          <div className="flex justify-between text-vd-meta"><span>Discount</span><span>-{currency} {Number(order.discount_amount).toFixed(2)}</span></div>
        )}
        <div className="flex justify-between border-t border-vd-divider pt-1.5 font-semibold text-vd-text">
          <span>Total</span><span className="tabular-nums">{currency} {total.toFixed(2)}</span>
        </div>
      </div>
    </section>
  );
}

function ItemLine({ item, currency }) {
  const [expanded, setExpanded] = useState(false);
  const mods = modifiersOf(item);
  const shown = expanded ? mods : mods.slice(0, MODIFIERS_COLLAPSED);
  const hidden = mods.length - shown.length;
  const lineTotal = (Number(item.subtotal) || (Number(item.price) || 0) * (Number(item.quantity) || 0)).toFixed(2);

  return (
    <div>
      <div className="flex items-start justify-between gap-3 text-sm">
        <p className="min-w-0 text-vd-body">
          <span className="font-semibold text-vd-text">{item.quantity}×</span> {item.name}
          {item.variation && <span className="text-vd-meta"> · {item.variation}</span>}
        </p>
        <span className="shrink-0 tabular-nums text-vd-body">{currency} {lineTotal}</span>
      </div>
      {mods.length > 0 && (
        <p className={`mt-0.5 text-[12px] leading-snug text-vd-meta ${expanded ? '' : 'line-clamp-2'}`}>
          {shown.join(' · ')}
          {!expanded && hidden > 0 && (
            <>
              {' '}
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="font-semibold text-vd-meta underline underline-offset-2 hover:text-vd-body"
              >
                +{hidden} more
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function MoneyRow({ label, value, currency }) {
  if (!value && value !== 0) return null;
  return (
    <div className="flex justify-between text-vd-meta">
      <span>{label}</span><span className="tabular-nums">{currency} {Number(value).toFixed(2)}</span>
    </div>
  );
}