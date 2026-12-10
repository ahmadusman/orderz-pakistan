import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/base44Client';
import { persistVendorData } from '@/lib/vendorPersist';
import { toast } from 'sonner';
import { PauseCircle, PlayCircle } from 'lucide-react';

// Pause / resume online ordering (extracted unchanged from the Orders screen).
// Writes both the vendor record and the public profile so the customer menu
// sees the pause immediately — the same dual write the screen always made.
export default function PauseOrdersDialog({ open, onOpenChange, vendor, onVendorUpdate }) {
  const [pauseDuration, setPauseDuration] = useState(30);

  const resume = async () => {
    await persistVendorData(vendor, { orders_paused_until: null });
    onVendorUpdate({ orders_paused_until: null });
    const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendor.id });
    if (profiles.length > 0) {
      await base44.entities.PublicVendorProfile.update(profiles[0].id, { orders_paused_until: null });
    }
    onOpenChange(false);
    toast.success('Online ordering resumed!');
  };

  const pause = async () => {
    const pauseUntil = new Date(Date.now() + pauseDuration * 60 * 1000).toISOString();
    await persistVendorData(vendor, { orders_paused_until: pauseUntil });
    onVendorUpdate({ orders_paused_until: pauseUntil });
    const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendor.id });
    if (profiles.length > 0) {
      await base44.entities.PublicVendorProfile.update(profiles[0].id, { orders_paused_until: pauseUntil });
    }
    onOpenChange(false);
    toast.success(`Online ordering paused for ${pauseDuration} minutes`);
  };

  const paused = vendor?.orders_paused_until && new Date(vendor.orders_paused_until) > new Date();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PauseCircle className="h-5 w-5 text-vd-pausedDot" />
            Pause Online Ordering
          </DialogTitle>
          <DialogDescription>Temporarily stop accepting new orders during rush hours</DialogDescription>
        </DialogHeader>
        <div className="space-y-6 py-4">
          {paused ? (
            <div className="rounded-vd-banner border border-vd-warnBorder bg-vd-warnBg p-4">
              <p className="font-semibold text-vd-warnText">Orders Currently Paused</p>
              <p className="mt-1 text-sm text-vd-warnText">
                Will resume at: <strong>{new Date(vendor.orders_paused_until).toLocaleTimeString()}</strong>
              </p>
              <Button onClick={resume} className="mt-4 w-full bg-vd-accent text-white hover:opacity-90">
                <PlayCircle className="mr-2 h-4 w-4" />Resume Ordering Now
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <Label className="text-base font-semibold">Pause Duration</Label>
                <div className="grid grid-cols-4 gap-2">
                  {[15, 30, 45, 60].map((mins) => (
                    <Button key={mins} variant={pauseDuration === mins ? 'default' : 'outline'} onClick={() => setPauseDuration(mins)} className="h-12">
                      {mins} min
                    </Button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[90, 120, 180].map((mins) => (
                    <Button key={mins} variant={pauseDuration === mins ? 'default' : 'outline'} onClick={() => setPauseDuration(mins)} className="h-12">
                      {mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}` : `${mins} min`}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="rounded-vd-banner border border-vd-warnBorder bg-vd-warnBg p-3">
                <p className="text-sm text-vd-warnText">
                  <strong>Note:</strong> Customers will see a countdown timer and won't be able to place orders until the pause ends.
                </p>
              </div>
              <Button onClick={pause} className="w-full bg-vd-pausedDot text-white hover:opacity-90">
                <PauseCircle className="mr-2 h-4 w-4" />Pause for {pauseDuration} Minutes
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}