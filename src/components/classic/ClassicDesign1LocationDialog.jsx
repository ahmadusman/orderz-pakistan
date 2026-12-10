import React from 'react';
import { MapPin } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import CustomerLocationPicker from './CustomerLocationPicker';

// Classic Design 1 — the customer's own delivery location, opened by tapping
// the "Deliver to" row in the brand header. Deliberately customer-only: the
// restaurant's address is never shown or written here.

export default function ClassicDesign1LocationDialog({
  open, onOpenChange, location, brandColor = '#2E6BE6',
}) {
  const address = location?.address || '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-0 rounded-2xl p-0">
        <div className="px-4 pt-4 pb-3 pr-10">
          <p className="text-[15px] font-bold leading-tight">Delivery location</p>
          <p className="mt-0.5 text-[11.5px] text-slate-500">Where should your order be delivered?</p>
        </div>

        <div className="px-4">
          <div className="flex items-start gap-2 rounded-xl border border-slate-200 p-3">
            <MapPin size={15} className="mt-0.5 shrink-0 text-slate-400" />
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">Deliver to</p>
              <p className="text-[13px] font-semibold leading-snug text-slate-700">
                {address || 'Set your location'}
              </p>
            </div>
          </div>
        </div>

        <div className="px-4 pt-3 pb-4">
          <CustomerLocationPicker
            location={location}
            brandColor={brandColor}
            onDone={() => onOpenChange(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}