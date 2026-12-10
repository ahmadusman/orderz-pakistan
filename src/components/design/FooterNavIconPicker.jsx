import React, { useState, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';
import FooterNavIcon from '@/components/webmenu/FooterNavIcon';
import FooterNavIconUpload from '@/components/design/FooterNavIconUpload';
import { FOOTER_NAV_ICONS } from '@/lib/footerNavIcons';

/**
 * FooterNavIconPicker — icon chooser for a footer-nav item, open to every slot
 * (Cart included). A searchable built-in library of restaurant-relevant icons
 * plus the custom-upload row (PNG/JPG/WEBP/SVG, auto-crop preview).
 */
export default function FooterNavIconPicker({ open, onOpenChange, activeColor, item, onPick }) {
  const [search, setSearch] = useState('');

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return FOOTER_NAV_ICONS;
    return FOOTER_NAV_ICONS.filter((i) => i.label.toLowerCase().includes(q) || i.name.includes(q));
  }, [search]);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setSearch(''); onOpenChange(v); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Choose an icon</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-gray-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search icons (pizza, coffee, gift…)" className="pl-8" />
          </div>
          <div className="grid grid-cols-6 gap-2 max-h-52 overflow-y-auto">
            {results.map((entry) => {
              const I = entry.Icon;
              return (
                <button
                  key={entry.name}
                  type="button"
                  title={entry.label}
                  onClick={() => { onPick({ type: 'lucide', name: entry.name }); onOpenChange(false); setSearch(''); }}
                  className={`flex items-center justify-center rounded-lg border p-2 hover:bg-gray-50 ${item?.icon?.type === 'lucide' && item.icon.name === entry.name ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}
                >
                  <I style={{ color: activeColor }} className="w-5 h-5" />
                </button>
              );
            })}
            {results.length === 0 && (
              <p className="col-span-6 text-xs text-gray-500 text-center py-4">No icons match “{search}”.</p>
            )}
          </div>
          {/* Custom upload — works on every slot, Cart included */}
          <FooterNavIconUpload
            item={item}
            activeColor={activeColor}
            onChange={(icon) => {
              onPick(icon || { type: 'lucide', name: 'utensils' });
              if (icon) onOpenChange(false);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}