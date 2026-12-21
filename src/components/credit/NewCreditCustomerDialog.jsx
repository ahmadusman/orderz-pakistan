import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/lib/dialogs';
import { Loader2, UserPlus } from 'lucide-react';

// Add someone to the udhaar book. The phone is the identity: an existing
// customer with the same number is flagged for credit instead of duplicated,
// which is what keeps one running balance per person.
export default function NewCreditCustomerDialog({ vendorId, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [limit, setLimit] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim() || !phone.trim()) {
      toast.error('Enter the customer’s name and phone number.');
      return;
    }
    setSaving(true);
    try {
      const res = await base44.functions.invoke('manageVendorCredit', {
        action: 'create_customer',
        customer_name: name.trim(),
        customer_phone: phone.trim(),
        credit_limit: Number(limit) || 0,
        vendor_id: vendorId || undefined,
      });
      const data = res.data || {};
      // Success is only claimed once the server has actually written the record.
      if (data.error) { toast.error(data.error); return; }
      if (data.success !== true || !data.customer?.id) {
        toast.error('Could not add the customer.');
        return;
      }
      // …and once the book has reloaded, so the new row is really on screen.
      const refreshed = await onCreated?.();
      if (refreshed === false) {
        toast.error('Customer saved, but the list could not refresh. Reload the page.');
        onClose?.();
        return;
      }
      toast.success(data.existing ? 'Existing customer added to the credit book' : 'Credit customer added');
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Could not add the customer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-amber-600" /> New credit customer
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs text-vd-meta">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer name" />
          </div>
          <div>
            <Label className="text-xs text-vd-meta">Phone number</Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 0300 1234567" inputMode="tel" />
          </div>
          <div>
            <Label className="text-xs text-vd-meta">Credit limit (optional)</Label>
            <Input type="number" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="No limit" />
          </div>
          <Button onClick={submit} disabled={saving} className="w-full">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Add customer'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}