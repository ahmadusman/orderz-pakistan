import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Copy, Loader2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

// Admin-only confirm step for duplicating a restaurant. The copy keeps the
// brand (logo, look, full menu) and leaves the new branch's own details blank.
export default function CloneVendorDialog({ open, onClose, source, onCloned }) {
  const [newName, setNewName] = useState('');
  const [isCloning, setIsCloning] = useState(false);

  useEffect(() => {
    if (open && source) setNewName(`${source.name || 'Restaurant'} (Copy)`);
    if (!open) setIsCloning(false);
  }, [open, source]);

  const handleClone = async () => {
    if (!source || !newName.trim() || isCloning) return;
    setIsCloning(true);
    try {
      const res = await base44.functions.invoke('cloneVendor', {
        source_vendor_id: source.vendor_id,
        new_name: newName.trim(),
      });
      const data = res?.data || {};
      if (data.error || data.success === false) throw new Error(data.error || 'Clone failed');
      toast.success(data.summary || 'Restaurant cloned');
      onCloned?.(data);
    } catch (error) {
      toast.error('Failed to clone restaurant: ' + (error.message || error));
      setIsCloning(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !isCloning && onClose?.()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="w-5 h-5 text-indigo-600" /> Clone Restaurant
          </DialogTitle>
          <DialogDescription>
            Duplicate <strong>{source?.name || 'this restaurant'}</strong> into a new listing. The logo, design and
            full menu are copied.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div>
            <Label>New restaurant name</Label>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Restaurant name"
              disabled={isCloning}
            />
          </div>

          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium mb-1">Left blank — set these on the copy:</p>
              <p>Address, opening hours, WhatsApp / phone / email, payment methods and delivery zone.</p>
            </div>
          </div>

          <div className="flex gap-2 pt-2 border-t">
            <Button variant="outline" className="flex-1" onClick={onClose} disabled={isCloning}>
              Cancel
            </Button>
            <Button
              className="flex-1 bg-indigo-600 hover:bg-indigo-700"
              onClick={handleClone}
              disabled={!newName.trim() || isCloning}
            >
              {isCloning ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Cloning…
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-2" /> Clone Restaurant
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}