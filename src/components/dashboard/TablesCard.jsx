import React from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import EmptyState from '@/components/dashboard/EmptyState';
import { Users } from 'lucide-react';

// Status dot + label pairs — the label is always present, never colour alone.
// available = accent · occupied = warn · reserved = series1 · cleaning = muted.
const STATUS = {
  available: { dot: 'bg-vd-accent', label: 'Available' },
  occupied: { dot: 'bg-vd-pausedDot', label: 'Occupied' },
  reserved: { dot: 'bg-vd-series1', label: 'Reserved' },
  cleaning: { dot: 'bg-vd-meta', label: 'Cleaning' },
};

// Floor & devices band — Tables card: the dashboard's inline floor grid
// restyled. The status select keeps the same updateTableStatus mutation.
export default function TablesCard({ tables = [], onStatusChange, onViewAll }) {
  const available = tables.filter(t => t.status === 'available').length;
  const occupied = tables.filter(t => t.status === 'occupied').length;

  return (
    <div className="vd-card flex flex-col gap-3.5 px-5 py-[18px]">
      <div className="flex flex-wrap items-baseline gap-2">
        <h3 className="vd-h3">Tables</h3>
        <span className="text-[13px] text-vd-meta">{available} available · {occupied} occupied</span>
        <span className="flex-1" />
        <button type="button" onClick={onViewAll} className="text-[13px] font-semibold text-vd-accent hover:underline">
          View all
        </button>
      </div>

      {tables.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No tables yet"
          description="Add your floor plan to take dine-in orders."
          action={{ label: 'Add tables →', onClick: onViewAll }}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 min-[700px]:grid-cols-3 min-[1100px]:grid-cols-4">
          {tables.slice(0, 8).map((table) => {
            const s = STATUS[table.status] || STATUS.available;
            return (
              <div key={table.id} className="flex flex-wrap items-center gap-2 rounded-vd-banner border border-vd-divider bg-vd-muted p-3">
                <div className="min-w-[96px] flex-1 basis-24">
                  <p className="truncate text-[13px] font-semibold text-vd-text">Table {table.table_number}</p>
                  <p className="text-xs text-vd-meta">{table.capacity} seats</p>
                </div>
                <Select
                  value={table.status}
                  onValueChange={(status) => onStatusChange({ id: table.id, status })}
                >
                  <SelectTrigger className="h-7 w-[104px] shrink-0 rounded-vd-control border border-vd-divider bg-vd-card text-xs font-medium text-vd-body">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.dot}`} />
                      <span className="truncate">{s.label}</span>
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS).map(([value, meta]) => (
                      <SelectItem key={value} value={value}>{meta.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}