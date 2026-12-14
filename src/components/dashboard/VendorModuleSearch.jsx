import React, { useMemo, useRef, useState } from 'react';
import { createPageUrl } from '@/utils';
import { NAV_GROUPS, isItemLocked } from '@/lib/vendorNav';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import { Search, Lock, ExternalLink } from 'lucide-react';

// The module search from the old sidebar, moved into the top bar. It still
// matches a label OR any synonym (the data in vendorNav.js is untouched) and
// still routes locked modules to the FeaturePreview upgrade screen.
export default function VendorModuleSearch({ effectiveTier, navigate, onAfterNavigate, vendorId }) {
  // Admin switches — same rule as the route guard (src/lib/moduleGate.js).
  const adminDisabled = useModuleAdminDisabled(vendorId);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return NAV_GROUPS.flatMap((g) => g.items)
      .filter((it) => it.label.toLowerCase().includes(q) || it.synonyms?.some((s) => s.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [query]);

  const go = (item) => {
    const locked = isItemLocked(item, effectiveTier);
    if (item.external) window.open(item.href, '_blank');
    else if (locked) navigate(`/FeaturePreview/${item.id}`);
    else navigate(createPageUrl(item.path));
    setQuery('');
    setFocused(false);
    onAfterNavigate?.();
  };

  const open = focused && query.trim().length > 0;

  return (
    <div className="relative shrink-0">
      <div className="h-9 w-[190px] bg-vd-card border border-vd-border rounded-vd-control px-2.5 flex items-center gap-2 focus-within:border-vd-accent transition-colors">
        <Search className="w-[15px] h-[15px] text-vd-meta shrink-0" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { setQuery(''); inputRef.current?.blur(); }
            if (e.key === 'Enter' && results[0]) go(results[0]);
          }}
          placeholder="Search modules"
          aria-label="Search modules"
          className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[13px] text-vd-text placeholder:text-vd-meta"
        />
      </div>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-64 rounded-lg border border-vd-border bg-vd-card shadow-lg overflow-hidden">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-[13px] text-vd-meta">No modules match</p>
          ) : (
            results.map((item) => {
              const Icon = item.icon;
              const locked = isItemLocked(item, effectiveTier);
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); go(item); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-vd-body hover:bg-vd-muted text-left"
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.external && <ExternalLink className="w-3 h-3 text-vd-meta" />}
                  {(locked || adminDisabled(item.id)) && <Lock className="w-3 h-3 text-vd-meta" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}