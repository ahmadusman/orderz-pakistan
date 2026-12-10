import React from 'react';
import { ArrowLeft, Shield } from 'lucide-react';

// Shown at the top of every vendor dashboard page while the logged-in account
// is an admin. Dark slate so it can't be mistaken for a vendor-facing alert,
// and it stays sticky so the way back to the admin panel is always reachable.
export default function AdminBackBanner({ viewingName, onBack }) {
  return (
    <div className="sticky top-0 z-50 flex h-[44px] shrink-0 items-center justify-between gap-3 bg-slate-900 px-4 text-white">
      <div className="flex min-w-0 items-center gap-2">
        <Shield className="h-4 w-4 shrink-0 text-amber-400" />
        <p className="truncate text-[13px] font-medium">
          Admin view{viewingName ? `: ${viewingName}` : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-[13px] font-semibold text-white transition hover:bg-white/20"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Admin Panel
      </button>
    </div>
  );
}