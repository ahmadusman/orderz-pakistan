import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { PackageX, Search } from 'lucide-react';
import { toast } from '@/lib/dialogs';

// The searchable availability list, shared verbatim by the top-bar button and
// the ⋯ overflow menu — the toggle logic exists once and is never duplicated.
// It only mounts while its popover is open, so the query runs on demand.
export function OutOfStockList({ vendorId }) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [togglingId, setTogglingId] = useState(null);

  const { data: items = [] } = useQuery({
    queryKey: ['dashboard-menu-items', vendorId],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: vendorId }),
    enabled: !!vendorId, staleTime: 60 * 1000,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? items.filter(i => i.name?.toLowerCase().includes(q)) : items;
    return list.slice(0, 30);
  }, [items, query]);

  const toggle = async (item) => {
    setTogglingId(item.id);
    try {
      await base44.entities.MenuItem.update(item.id, { is_available: !item.is_available });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-menu-items', vendorId] });
      toast.success(item.is_available ? `${item.name} marked unavailable` : `${item.name} available again`);
    } catch {
      toast.error('Failed to update item');
    }
    setTogglingId(null);
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-vd-text">Toggle item availability</p>
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-vd-meta absolute left-2.5 top-1/2 -translate-y-1/2" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search items…"
          className="h-8 pl-8 text-sm"
        />
      </div>
      <div className="max-h-64 overflow-y-auto -mx-1 divide-y divide-vd-divider">
        {filtered.length === 0 && (
          <p className="text-xs text-vd-meta px-2 py-3 text-center">No items found</p>
        )}
        {filtered.map(item => (
          <div key={item.id} className="flex items-center justify-between px-2 py-2">
            <span className={`text-sm truncate ${item.is_available === false ? 'text-vd-meta line-through' : 'text-vd-body'}`}>
              {item.name}
            </span>
            <Switch
              checked={item.is_available !== false}
              disabled={togglingId === item.id}
              onCheckedChange={() => toggle(item)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// Quick out-of-stock action: 36px outline bar button (card surface, 1px border
// token, 9px radius, 13px/600 label, 15px icon). Reuses MenuItem.is_available.
export default function OutOfStockQuickAction({ vendorId }) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="h-9 px-3 inline-flex items-center gap-2 rounded-vd-control border border-vd-border bg-vd-card text-[13px] font-semibold text-vd-body hover:border-vd-accent transition whitespace-nowrap">
          <PackageX className="w-[15px] h-[15px]" />
          Mark item unavailable
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72" align="end">
        <OutOfStockList vendorId={vendorId} />
      </PopoverContent>
    </Popover>
  );
}