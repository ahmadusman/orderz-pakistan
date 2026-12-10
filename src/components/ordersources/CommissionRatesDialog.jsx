import React, { useState, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/base44Client';
import { PLATFORM_LABELS, DEFAULT_RATES, resolveRates } from '@/lib/orderSources';
import { toast } from '@/lib/dialogs';

// Vendors set their real negotiated aggregator commission rates here. A vendor
// paying 22% on Uber Eats sees 22% everywhere — never a hardcoded default.
export default function CommissionRatesDialog({ open, onOpenChange, user }) {
  const [rates, setRates] = useState(() => resolveRates(user?.aggregator_commission_rates));
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (open) setRates(resolveRates(user?.aggregator_commission_rates));
  }, [open, user]);

  const keys = Object.keys(PLATFORM_LABELS);

  const handleSave = async () => {
    setSaving(true);
    try {
      await base44.auth.updateMe({ aggregator_commission_rates: rates });
      toast.success('Commission rates saved.');
      onOpenChange(false);
    } catch (e) {
      toast.error('Could not save rates: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Your aggregator commission rates</DialogTitle>
          <DialogDescription>
            Set the real rate you pay each marketplace. These power the commission-saved estimate and the aggregator breakdown. The “Other” rate is used for the direct savings figure.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {keys.map((k) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <Label htmlFor={`rate-${k}`} className="flex-1">{PLATFORM_LABELS[k]}</Label>
              <div className="flex items-center gap-1">
                <Input
                  id={`rate-${k}`}
                  type="number" min={0} max={100} step={0.5}
                  value={rates[k] ?? DEFAULT_RATES[k]}
                  onChange={(e) => setRates((r) => ({ ...r, [k]: parseFloat(e.target.value) || 0 }))}
                  className="w-24 text-right"
                />
                <span className="text-gray-400 text-sm">%</span>
              </div>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save rates'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}