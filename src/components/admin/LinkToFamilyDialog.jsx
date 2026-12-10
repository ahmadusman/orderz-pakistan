import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';
import BranchRestaurantPicker from './BranchRestaurantPicker';

// ONE-TIME BACKFILL for clones created before lineage was recorded (or a clone
// that was made by hand): tag an existing store as a clone of a chosen main
// store. Writes the same two fields cloneVendor writes — nothing else changes,
// and the two stores stay fully independent.
export default function LinkToFamilyDialog({ open, onOpenChange, profiles = [], onLinked }) {
  const [mainId, setMainId] = useState('');
  const [cloneId, setCloneId] = useState('');
  const [saving, setSaving] = useState(false);

  const options = (profiles || []).map((p) => ({
    id: p.vendor_id,
    name: p.vendor_store_name || p.vendor_id,
    unclaimed: p.claim_status === 'unclaimed' || p.is_admin_created === true,
  }));

  const close = () => {
    onOpenChange(false);
    setMainId('');
    setCloneId('');
  };

  const handleSubmit = async () => {
    if (!mainId || !cloneId) {
      toast.error('Choose both the main store and the store to link.');
      return;
    }
    if (mainId === cloneId) {
      toast.error('A store cannot be its own clone.');
      return;
    }
    const main = (profiles || []).find((p) => p.vendor_id === mainId);
    const clone = (profiles || []).find((p) => p.vendor_id === cloneId);
    if (!main || !clone) {
      toast.error('Those stores could not be loaded.');
      return;
    }

    setSaving(true);
    try {
      // The family id is the MAIN store's own vendor id — the same rule
      // cloneVendor uses, so later clones of either store join this family.
      const familyId = String(main.store_family_id || '').trim() || mainId;
      if (String(main.store_family_id || '').trim() !== familyId) {
        await base44.entities.PublicVendorProfile.update(main.id, { store_family_id: familyId });
      }
      await base44.entities.PublicVendorProfile.update(clone.id, {
        store_family_id: familyId,
        cloned_from_vendor_id: mainId,
      });
      toast.success(`${clone.vendor_store_name || 'Store'} linked to ${main.vendor_store_name || 'store'}.`);
      onLinked?.();
      close();
    } catch (e) {
      toast.error(e.message || 'Could not link the store.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Link a store to a family</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            For clones made before families were recorded. This only tags the store for grouping — the two
            stores keep their own menu, orders and loyalty.
          </p>

          <div>
            <Label className="text-xs">Main store</Label>
            <BranchRestaurantPicker
              options={options}
              value={mainId}
              onChange={setMainId}
              placeholder="Choose the store the family is named after"
              disabled={saving}
            />
          </div>

          <div>
            <Label className="text-xs">Store to link as its clone</Label>
            <BranchRestaurantPicker
              options={options.filter((o) => o.id !== mainId)}
              value={cloneId}
              onChange={setCloneId}
              placeholder="Choose the store to add to this family"
              disabled={saving}
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button className="flex-1 bg-teal-600 hover:bg-teal-700" onClick={handleSubmit} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Link to family
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}