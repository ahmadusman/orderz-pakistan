import React from 'react';
import { Check, Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';
import { channelOf, channelShortLabel } from '@/lib/orderChannel';

// Elapsed-time urgency — the same thresholds as the dashboard Kitchen Display
// (>30m red, >15m orange, else blue), sized to be read from two metres.
// A round ticket clocks from the round's fired_at (round 2 is fresh food),
// falling back to the order's created_date for whole-order tickets.
function urgency(order, now) {
  const anchor = order._roundAt || order.created_date;
  const mins = Math.floor((now - new Date(anchor).getTime()) / 60000);
  if (mins > 30) return { mins, bar: 'bg-red-600', text: 'text-red-600' };
  if (mins > 15) return { mins, bar: 'bg-orange-500', text: 'text-orange-500' };
  return { mins, bar: 'bg-blue-500', text: 'text-blue-600' };
}

// Channel chip colours, keyed by the CANONICAL channel (see lib/orderChannel).
const SOURCE_CHIP = {
  web_menu: 'bg-blue-100 text-blue-800',
  mobile_app: 'bg-blue-100 text-blue-800',
  whatsapp: 'bg-blue-100 text-blue-800',
  phone: 'bg-blue-100 text-blue-800',
  qr_general: 'bg-blue-100 text-blue-800',
  aggregator: 'bg-blue-100 text-blue-800',
  unknown: 'bg-blue-100 text-blue-800',
  pos: 'bg-purple-100 text-purple-800',
  kiosk: 'bg-orange-100 text-orange-800',
  table_ordering: 'bg-teal-100 text-teal-800',
  qr_table: 'bg-teal-100 text-teal-800',
};

// One kitchen ticket, wall-display sized: huge numbers, huge names, one giant
// action. Voided lines stay visible (red, struck through) so the kitchen
// always sees what was pulled off a check — same rule as the dashboard view.
// A check's still-cooking round arrives as its own ticket (_roundKey /
// _roundIndex), marking ready independently of earlier rounds.
export default function StandaloneKitchenTicket({ order, now, isNew, tab, isPending, onMarkReady }) {
  const u = urgency(order, now);
  // Kitchen staff call out the ticket number, not the customer — nameless POS
  // orders show the order token prominently (same rule as the dashboard).
  const isWalkIn = !order.customer_name || order.customer_name.trim().toLowerCase() === 'walk-in customer';
  const title = isWalkIn ? `#${order.order_token || order.order_number}` : order.customer_name;
  const voidedById = Object.fromEntries((order.voided_lines || []).map((v) => [v.line_id, v]));
  const readyFor = Math.floor((now - new Date(order.updated_date).getTime()) / 60000);

  return (
    <div className={cn('rounded-2xl overflow-hidden bg-white text-gray-900 shadow-xl', isNew && 'ring-8 ring-yellow-400 animate-pulse')}>
      <div className="flex items-stretch">
        {/* Urgency stripe — colour carries the age at a glance from afar */}
        <div className={cn('w-3 shrink-0', u.bar)} />
        <div className="flex-1 min-w-0 p-5">
          {isNew && (
            <span className="inline-block bg-yellow-400 text-yellow-900 text-lg font-extrabold px-3 py-1 rounded-full animate-bounce mb-2">
              ⚡ NEW
            </span>
          )}
          {order._roundIndex && (
            <span className="inline-block bg-indigo-100 text-indigo-700 text-lg font-extrabold px-3 py-1 rounded-full mb-2">
              Round {order._roundIndex} of {order._roundTotal}
            </span>
          )}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-4xl font-black leading-tight truncate">{title}</h2>
              <div className="flex items-center gap-2 mt-1 text-lg text-gray-500 flex-wrap">
                {SOURCE_CHIP[channelOf(order)] && (
                  <span className={cn('text-xs font-bold uppercase px-2 py-0.5 rounded-full', SOURCE_CHIP[channelOf(order)])}>
                    {channelShortLabel(order)}
                  </span>
                )}
                <span className="font-semibold">
                  {order.order_type === 'delivery' ? 'Delivery'
                    : order.order_type === 'pickup' ? 'Pickup' : 'Dine In'}
                </span>
                {order.table_number && (
                  <span className="font-bold text-gray-700">Table {order.table_number}</span>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className={cn('text-5xl font-black leading-none', u.text)}>{u.mins}m</div>
              <p className="text-sm text-gray-400 mt-1">
                {new Date(order._roundAt || order.created_date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
              </p>
            </div>
          </div>

          {order.is_scheduled && order.scheduled_for && (
            <div className="mt-3 flex items-center gap-2 text-lg font-bold text-cyan-800 bg-cyan-50 rounded-lg px-3 py-1.5">
              <Calendar className="w-5 h-5" />
              Scheduled for {new Date(order.scheduled_for).toLocaleString([], {
                weekday: 'short', month: 'short', day: 'numeric',
                hour: 'numeric', minute: '2-digit',
              })}
            </div>
          )}

          {order.notes && (
            <div className="mt-3 text-xl font-bold text-red-700 bg-red-50 border-2 border-red-300 rounded-lg px-3 py-1.5">
              📝 {order.notes}
            </div>
          )}

          <ul className="mt-4 space-y-3">
            {(order.items || []).map((item, i) => {
              const v = item.line_id ? voidedById[item.line_id] : null;
              return (
                <li key={item.line_id || i} className="flex gap-4">
                  <span className={cn('text-3xl font-black min-w-[48px] text-right', v ? 'text-red-600 line-through' : 'text-gray-900')}>
                    {item.quantity}×
                  </span>
                  <div className="min-w-0">
                    <p className={cn('text-2xl font-bold leading-snug', v && 'text-red-600 line-through')}>
                      {item.name}
                    </p>
                    {!v && item.created_by === 'qr_tableside' && (
                      <span className="inline-flex items-center text-sm font-bold text-teal-700 bg-teal-50 border border-teal-300 rounded-full px-2 py-0.5 mt-1">
                        QR · guest
                      </span>
                    )}
                    {v && (
                      <p className="text-lg font-bold text-red-600 uppercase">
                        ⚠ Voided{v.reason ? ` — ${v.reason}` : ''}
                      </p>
                    )}
                    {!v && item.variation && (
                      <p className="text-lg text-gray-600">{item.variation}</p>
                    )}
                    {!v && (item.customizations || []).map((c, j) => (
                      <p key={j} className="text-lg font-bold text-amber-700">
                        {c.group ? `${c.group}: ` : ''}{c.option}
                      </p>
                    ))}
                    {!v && (item.addons || []).map((a, j) => (
                      <p key={j} className="text-lg text-gray-600">+ {a}</p>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>

          {tab === 'open' ? (
            <button
              onClick={() => onMarkReady(order.id, order._roundKey)}
              disabled={isPending}
              className="mt-5 w-full h-16 rounded-xl bg-green-600 text-white text-2xl font-extrabold flex items-center justify-center gap-2 active:bg-green-700 disabled:opacity-60"
            >
              <Check className="w-7 h-7" />
              {order._roundIndex ? `Round ${order._roundIndex} Ready` : 'Mark Ready'}
            </button>
          ) : (
            <p className="mt-4 text-lg text-gray-500 font-semibold">
              Ready {readyFor}m ago
            </p>
          )}
        </div>
      </div>
    </div>
  );
}