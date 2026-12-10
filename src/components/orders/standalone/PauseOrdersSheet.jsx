import React, { useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { PauseCircle, PlayCircle } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { persistVendorData } from '@/lib/vendorPersist';
import { toast } from 'sonner';

const DURATIONS = [15, 30, 45, 60, 90, 120];

// Pause/resume online ordering, standalone touch version. Same persistence as
// the dashboard dialog: vendor user record + public profile (the customer menu
// reads the profile), so both surfaces agree.
export default function PauseOrdersSheet({ open, onOpenChange, user, onVendorUpdate }) {
  const [duration, setDuration] = useState(30);
  const paused = !!(user?.orders_paused_until && new Date(user.orders_paused_until) > new Date());
  const [busy, setBusy] = useState(false);

  const apply = async (until, message) => {
    setBusy(true);
    try {
      await persistVendorData(user, { orders_paused_until: until });
      onVendorUpdate({ orders_paused_until: until });
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      if (profiles.length > 0) {
        await base44.entities.PublicVendorProfile.update(profiles[0].id, { orders_paused_until: until });
      }
      toast.success(message);
      onOpenChange(false);
    } catch (e) {
      toast.error('Could not update ordering status: ' + (e.message || e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl p-5" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        <SheetHeader className="text-left">
          <SheetTitle className="flex items-center gap-2 text-left">
            <PauseCircle className="w-5 h-5 text-orange-600" />
            {paused ? 'Ordering is paused' : 'Pause online ordering'}
          </SheetTitle>
          <SheetDescription>
            {paused
              ? 'Customers cannot place orders until you resume.'
              : 'Temporarily stop accepting new orders during a rush.'}
          </SheetDescription>
        </SheetHeader>

        {paused ? (
          <Button
            className="w-full h-12 mt-5 bg-green-600 hover:bg-green-700 text-base font-bold"
            disabled={busy}
            onClick={() => apply(null, 'Online ordering resumed!')}
          >
            <PlayCircle className="w-5 h-5 mr-2" />
            Resume ordering now
          </Button>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {DURATIONS.map((mins) => (
                <button
                  key={mins}
                  onClick={() => setDuration(mins)}
                  className={`h-12 rounded-xl text-sm font-bold border transition ${
                    duration === mins
                      ? 'bg-orange-600 text-white border-transparent'
                      : 'bg-white text-gray-700 border-gray-200 active:bg-gray-50'
                  }`}
                >
                  {mins >= 60 ? `${mins / 60} hr${mins > 60 ? ` ${mins % 60}m` : ''}` : `${mins} min`}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500">
              Customers see a countdown timer and cannot place orders until the pause ends.
            </p>
            <Button
              className="w-full h-12 bg-orange-600 hover:bg-orange-700 text-base font-bold"
              disabled={busy}
              onClick={() => apply(new Date(Date.now() + duration * 60000).toISOString(), `Online ordering paused for ${duration} minutes`)}
            >
              <PauseCircle className="w-5 h-5 mr-2" />
              Pause for {duration} minutes
            </Button>
          </div>
        )}

        <Button variant="outline" className="w-full h-12 mt-2" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </SheetContent>
    </Sheet>
  );
}