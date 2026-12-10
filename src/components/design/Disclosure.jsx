import React, { useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';

// Collapsible "Advanced options" disclosure. Remembers open/closed state per
// section + id across sessions via localStorage.
export default function Disclosure({ id, section, label = 'Advanced options', defaultOpen = false, children }) {
  const storageKey = `ds_disclosure_${section}_${id}`;
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    try {
      const v = localStorage.getItem(storageKey);
      if (v !== null) setOpen(v === '1');
    } catch { /* ignore */ }
  }, [storageKey]);

  const toggle = () => setOpen((o) => {
    const n = !o;
    try { localStorage.setItem(storageKey, n ? '1' : '0'); } catch { /* ignore */ }
    return n;
  });

  return (
    <div className="border-t pt-3">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={toggle}
        className="w-full justify-between text-gray-500 hover:text-gray-900 hover:bg-gray-50"
      >
        <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </Button>
      {open && <div className="pt-3 space-y-6">{children}</div>}
    </div>
  );
}