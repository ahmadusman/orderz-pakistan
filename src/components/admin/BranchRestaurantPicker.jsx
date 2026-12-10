import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Check, ChevronsUpDown, Search } from 'lucide-react';

// Searchable restaurant picker shared by the branch-parent field and the
// import-source field. `options` is [{ id, name, unclaimed }]; nothing here
// reads or writes data — the caller owns the selection.
export default function BranchRestaurantPicker({
  options = [],
  value,
  onChange,
  placeholder = 'Choose a restaurant',
  emptyText = 'No restaurants found.',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selected = options.find((o) => o.id === value);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return needle ? options.filter((o) => o.name.toLowerCase().includes(needle)) : options;
  }, [options, search]);

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setSearch('');
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-between font-normal" disabled={disabled}>
          <span className={`truncate ${selected ? '' : 'text-muted-foreground'}`}>
            {selected ? selected.name : placeholder}
          </span>
          <ChevronsUpDown className="w-4 h-4 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Search className="w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search restaurants..."
            className="w-full bg-transparent text-sm outline-none"
          />
        </div>
        <ScrollArea className="h-[220px]">
          {filtered.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">{emptyText}</p>
          ) : (
            filtered.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  onChange(o.id);
                  setOpen(false);
                  setSearch('');
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <span className="truncate">{o.name}</span>
                <span className="flex items-center gap-2 shrink-0">
                  {o.unclaimed && (
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                      Unclaimed
                    </Badge>
                  )}
                  {value === o.id && <Check className="w-4 h-4 text-teal-600" />}
                </span>
              </button>
            ))
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}