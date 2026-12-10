import React from 'react';
import { createPageUrl } from '@/utils';
import EmptyState from '@/components/dashboard/EmptyState';
import { Star } from 'lucide-react';

// Performance band, card 3 — Top 5 popular items. Not a chart: five rows with
// a 20px numeral chip on a muted surface, the item name, and "n sold" muted
// right-aligned. Rank movement vs the same prior period is preserved from the
// old analytics widget.
export default function TopItemsCard({ items = [], menuItemCount = 0 }) {
  return (
    <div className="vd-card p-5">
      <h3 className="vd-h3">Top 5 popular items</h3>

      {items.length === 0 ? (
        <div className="mt-2">
          <EmptyState
            icon={Star}
            title="No sales yet"
            description="Your best sellers will appear here."
            action={menuItemCount === 0 ? { label: 'Add menu items →', onClick: () => { window.location.href = createPageUrl('MenuManagement'); } } : undefined}
          />
        </div>
      ) : (
        <ol className="mt-3 flex flex-col gap-2.5">
          {items.map((item) => (
            <li key={item.name} className="flex items-center gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-vd-control bg-vd-muted text-xs font-semibold text-vd-body">
                {item.rank}
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-vd-text">{item.name}</span>
              {item.prevRank && item.prevRank !== item.rank && (
                <span className={`shrink-0 text-xs ${item.prevRank > item.rank ? 'text-vd-accentText' : 'text-vd-dangerChipText'}`}>
                  was #{item.prevRank}
                </span>
              )}
              <span className="shrink-0 text-right text-[13px] text-vd-meta">{item.count} sold</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}