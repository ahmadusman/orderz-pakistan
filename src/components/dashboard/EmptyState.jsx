import React from 'react';
import { Button } from '@/components/ui/button';

// Shared empty / error state for every Dashboard block.
// icon        — muted, matching the block's subject
// title       — what this block is, in plain language
// description — one sentence on why it is empty and what will fill it
// action      — optional { label, onClick } for the single most useful next step
// Vertically centred within the block's normal height (callers size the wrapper).
export default function EmptyState({ icon: Icon, title, description, action, className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center text-center h-full w-full py-6 px-4 ${className}`}>
      {Icon && (
        <div className="mb-2">
          <Icon className="w-10 h-10 text-vd-border" />
        </div>
      )}
      <p className="text-sm font-semibold text-vd-body">{title}</p>
      {description && <p className="text-xs text-vd-meta mt-1 max-w-xs leading-relaxed">{description}</p>}
      {action && (
        <Button variant="link" onClick={action.onClick} className="mt-2 h-auto p-0 text-vd-accent font-medium text-sm">
          {action.label}
        </Button>
      )}
    </div>
  );
}