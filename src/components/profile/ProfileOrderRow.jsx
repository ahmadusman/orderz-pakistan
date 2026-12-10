import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { stashReorder } from '@/lib/customerReorder';

const STATUS = {
  pending: { label: 'Pending', color: '#b45309' },
  confirmed: { label: 'Confirmed', color: '#1d4ed8' },
  preparing: { label: 'Preparing', color: '#6d28d9' },
  ready: { label: 'Ready', color: '#047857' },
  out_for_delivery: { label: 'On the way', color: '#4338ca' },
  delivered: { label: 'Delivered', color: '#047857' },
  scheduled: { label: 'Scheduled', color: '#1d4ed8' },
  cancelled: { label: 'Cancelled', color: '#b91c1c' },
};

const money = (amount, currency) => `${currency || ''} ${Number(amount || 0).toFixed(2)}`.trim();

// One past order: date, store, what was in it, total, status — plus Reorder,
// which hands the lines to that store's menu (see lib/customerReorder).
export default function ProfileOrderRow({ order, vendorName, currency }) {
  const navigate = useNavigate();
  const items = Array.isArray(order?.items) ? order.items : [];
  const status = STATUS[order?.status] || { label: order?.status || '—', color: 'var(--of-color-text-muted)' };
  const summary = items.length === 0
    ? 'No items'
    : items.length === 1
      ? `${items[0].quantity || 1}× ${items[0].name}`
      : `${items[0].quantity || 1}× ${items[0].name} +${items.length - 1} more`;

  const reorder = () => {
    if (!stashReorder(order)) return;
    navigate(`/WebMenu?vendor=${order.vendor_id}`);
  };

  return (
    <div className="p-3 rounded-xl" style={{ border: '1px solid var(--of-color-card-border)' }}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: 'var(--of-color-text)' }}>
            {vendorName || 'Store'}
          </p>
          <p className="text-[11px] flex items-center gap-1 mt-0.5" style={{ color: 'var(--of-color-text-muted)' }}>
            <CalendarDays className="w-3 h-3" />
            {order?.created_date ? new Date(order.created_date).toLocaleDateString() : '—'}
            <span>·</span>
            {order?.order_number ? `#${order.order_number}` : ''}
          </p>
        </div>
        <span className="text-xs font-bold shrink-0" style={{ color: status.color }}>{status.label}</span>
      </div>

      <p className="text-xs mt-2 truncate" style={{ color: 'var(--of-color-text-muted)' }}>{summary}</p>

      <div className="flex items-center justify-between mt-2 gap-2">
        <span className="text-sm font-bold" style={{ color: 'var(--of-color-text)' }}>
          {money(order?.total_amount, currency)}
        </span>
        <Button size="sm" variant="outline" onClick={reorder} className="h-7 text-xs">
          <Store className="w-3 h-3 mr-1" />
          Reorder
        </Button>
      </div>
    </div>
  );
}