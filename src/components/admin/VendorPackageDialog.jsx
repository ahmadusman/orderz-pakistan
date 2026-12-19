import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Loader2, Package } from 'lucide-react';
import { normalizePackage } from '@/lib/packageTier';
import { packageDisplayName } from '@/lib/planOptions';

// The admin's package control for one vendor: set any package, up or down, with
// an optional expiry. Every change goes through the manageVendorAdmin backend
// function (action 'set_package'), which verifies the caller is an admin and
// writes both the vendor's account and its public profile.
export default function VendorPackageDialog({ vendor, open, onOpenChange, onSaved }) {
  const [pkg, setPkg] = useState('standard');
  const [expires, setExpires] = useState('');

  useEffect(() => {
    if (!vendor) return;
    setPkg(normalizePackage(vendor.subscription_package));
    setExpires(vendor.subscription_expires ? String(vendor.subscription_expires).slice(0, 10) : '');
  }, [vendor]);

  const save = useMutation({
    mutationFn: () => base44.functions.invoke('manageVendorAdmin', {
      vendor_id: vendor.id,
      action: 'set_package',
      package_type: pkg,
      expires: expires || null,
    }),
    onSuccess: (res) => {
      toast.success(res?.data?.summary || 'Package updated');
      onSaved?.();
      onOpenChange(false);
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || 'Could not update the package'),
  });

  if (!vendor) return null;

  const current = normalizePackage(vendor.subscription_package);
  const currentExpires = vendor.subscription_expires ? String(vendor.subscription_expires).slice(0, 10) : '';
  const changed = pkg !== current || expires !== currentExpires;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="w-5 h-5 text-indigo-600" />
            Package — {vendor.vendor_store_name || vendor.full_name}
          </DialogTitle>
          <DialogDescription>
            Upgrade or downgrade this vendor's package. It applies immediately and replaces the current one.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between text-sm p-3 bg-gray-50 rounded-lg">
            <span className="text-gray-600">Current package</span>
            <Badge>{packageDisplayName(current)}</Badge>
          </div>

          <div className="space-y-2">
            <Label>New package</Label>
            <Select value={pkg} onValueChange={setPkg}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="starter">Starter</SelectItem>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="all_in_one">All-in-One</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Expires (optional)</Label>
            <Input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            <p className="text-xs text-gray-500">Leave empty for no expiry. The vendor gets exactly the modules of the package you pick here.</p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !changed}>
              {save.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Apply package
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}