import React from 'react';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';

// Persistent bar shown above the live preview while a template is being
// previewed (non-destructive). Cancel restores the pre-preview draft exactly.
export default function PreviewBar({ previewing, onApply, onCancel }) {
  if (!previewing) return null;
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm">
      <div className="flex items-center gap-2 min-w-0">
        <span className="shrink-0 text-amber-600" aria-hidden>👁</span>
        <span className="truncate">
          Previewing <span className="font-semibold text-amber-900">&ldquo;{previewing.name}&rdquo;</span>
          <span className="hidden sm:inline text-amber-700/70"> — not applied yet</span>
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button size="sm" onClick={onApply} className="bg-amber-600 hover:bg-amber-700 text-white">
          <Check className="w-4 h-4 mr-1" />Apply
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          <X className="w-4 h-4 mr-1" />Cancel
        </Button>
      </div>
    </div>
  );
}