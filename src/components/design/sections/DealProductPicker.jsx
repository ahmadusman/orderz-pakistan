import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Check, ChevronDown, ChevronRight, Search } from 'lucide-react';

const UNCATEGORISED = '__uncategorised';

// Category-wise product picker for a deal. It is handed the vendor's FULL menu
// (every category, every item — see src/lib/menuPickerData.js) so any dish can
// be featured; nothing is hidden by availability or a page limit. Groups follow
// the vendor's own category order and collapse, items with no matching category
// land under "Uncategorised", and the search box filters across every group.
export default function DealProductPicker({ value, onChange, products = [], categories = [] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(() => new Set());

  const selected = products.find((p) => p.id === value);

  const groups = useMemo(() => {
    const known = new Set(categories.map((c) => c.id));
    const buckets = new Map();
    categories.forEach((c) => buckets.set(c.id, []));
    products.forEach((p) => {
      const key = p.category_id && known.has(p.category_id) ? p.category_id : UNCATEGORISED;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(p);
    });
    const ordered = categories
      .map((c) => ({ id: c.id, name: c.name, items: buckets.get(c.id) || [] }))
      .filter((g) => g.items.length > 0);
    if (buckets.get(UNCATEGORISED)?.length) {
      ordered.push({ id: UNCATEGORISED, name: 'Uncategorised', items: buckets.get(UNCATEGORISED) });
    }
    return ordered;
  }, [products, categories]);

  const term = query.trim().toLowerCase();
  const visible = term
    ? groups
      .map((g) => ({ ...g, items: g.items.filter((p) => (p.name || '').toLowerCase().includes(term)) }))
      .filter((g) => g.items.length > 0)
    : groups;

  const toggle = (id) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const pick = (id) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery(''); }}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-8 w-full justify-between text-sm font-normal"
          aria-label="Pick a product"
        >
          <span className={selected ? 'truncate' : 'truncate text-muted-foreground'}>
            {selected ? selected.name : 'Pick a product'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <div className="p-2 border-b">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search all products…"
              className="h-8 pl-7 text-sm"
            />
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto py-1">
          {value && (
            <button
              type="button"
              onClick={() => pick('')}
              className="w-full text-left px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent"
            >
              Clear selection
            </button>
          )}
          {visible.length === 0 && (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              {products.length === 0 ? 'No products yet — add them in Menu first.' : 'No products match your search.'}
            </p>
          )}
          {visible.map((g) => {
            const isCollapsed = !term && collapsed.has(g.id);
            return (
              <div key={g.id}>
                <button
                  type="button"
                  onClick={() => toggle(g.id)}
                  className="w-full flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:bg-accent"
                >
                  {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  <span className="truncate">{g.name}</span>
                  <span className="ml-auto font-normal normal-case tabular-nums">{g.items.length}</span>
                </button>
                {!isCollapsed && g.items.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => pick(p.id)}
                    className="w-full flex items-center gap-2 pl-6 pr-2 py-1.5 text-sm text-left hover:bg-accent"
                  >
                    <span className="truncate flex-1">{p.name}</span>
                    {p.id === value && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}