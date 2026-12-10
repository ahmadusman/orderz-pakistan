import React from 'react';

// Shared KDS line renderer for the dashboard ticket. Voided lines stay
// visible (red, struck through) so the kitchen always sees what was pulled
// off a check. Per-item customizations (spice level, protein choices…) are
// kitchen-critical and render bold-amber under the item name.
export default function KitchenTicketLines({ ticket }) {
  const voidedById = Object.fromEntries(
    (ticket.voided_lines || []).map((v) => [v.line_id, v])
  );
  return (ticket.items || []).map((item, index) => {
    const voidInfo = item.line_id ? voidedById[item.line_id] : null;
    return (
      <div key={item.line_id || index} className="flex gap-2">
        <span className={`font-bold min-w-[20px] ${voidInfo ? 'text-red-600 line-through' : 'text-gray-900'}`}>
          {item.quantity}
        </span>
        <div className="flex-1">
          <div className={`font-semibold ${voidInfo ? 'text-red-600 line-through' : 'text-gray-900'}`}>
            {item.name}
          </div>
          {!voidInfo && item.created_by === 'qr_tableside' && (
            <div className="text-[10px] font-bold text-teal-600">
              QR · guest
            </div>
          )}
          {voidInfo && (
            <div className="text-xs font-bold text-red-600 uppercase">
              ⚠ Voided{voidInfo.reason ? ` — ${voidInfo.reason}` : ''}
            </div>
          )}
          {!voidInfo && item.variation && (
            <div className="text-xs text-gray-600 ml-4">
              {item.variation}
            </div>
          )}
          {!voidInfo && (item.customizations || []).map((c, i) => (
            <div key={i} className="text-xs font-bold text-amber-700 ml-4">
              {c.group ? `${c.group}: ` : ''}{c.option}
            </div>
          ))}
          {!voidInfo && item.addons?.map((addon, i) => (
            <div key={i} className="text-xs text-gray-600 ml-4">
              {addon}
            </div>
          ))}
        </div>
      </div>
    );
  });
}