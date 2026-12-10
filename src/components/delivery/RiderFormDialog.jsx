import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  password: '',
  vehicle_type: 'bike',
  vehicle_number: '',
  is_active: true,
};

// Add/edit dialog for DeliveryRider records. This is the single rider form,
// shared by Delivery Management and the order assignment dialog, so a vendor
// who opens assignment and finds no riders is one tap away from creating one.
// The password field is kept for parity with the legacy invite flow (an email
// + password pair invites the rider as a login user) but is never stored on
// the rider record itself.
export default function RiderFormDialog({ open, onOpenChange, rider = null, vendorId, onSaved }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    if (!open) return;
    setForm(rider
      ? {
          name: rider.name || '',
          phone: rider.phone || '',
          email: rider.email || '',
          password: '',
          vehicle_type: rider.vehicle_type || 'bike',
          vehicle_number: rider.vehicle_number || '',
          is_active: rider.is_active !== false,
        }
      : EMPTY_FORM);
  }, [open, rider]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!rider && form.email && form.password) {
        try {
          await base44.users.inviteUser(form.email, 'user');
          toast.success(`Invitation sent to ${form.email}. The rider can now login with their email and set their password.`);
        } catch (error) {
          toast.error('Failed to send invitation. Creating rider without login access.');
        }
      }
      const data = { ...form };
      delete data.password;
      return rider
        ? base44.entities.DeliveryRider.update(rider.id, data)
        : base44.entities.DeliveryRider.create({ ...data, vendor_id: vendorId });
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['riders'] });
      toast.success(rider ? 'Rider updated' : `${form.name} added as a rider`);
      onOpenChange(false);
      onSaved?.(saved);
    },
    onError: () => toast.error('Failed to save rider'),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{rider ? 'Edit Rider' : 'Add New Rider'}</DialogTitle>
          <DialogDescription>Enter rider details</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Name *</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Rider name"
            />
          </div>
          <div className="space-y-2">
            <Label>Phone *</Label>
            <Input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Phone number"
            />
          </div>
          <div className="space-y-2">
            <Label>Email (for Login - Optional)</Label>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Rider's email for login access"
            />
            <p className="text-xs text-gray-500">This email will be used for rider to login to the Rider App</p>
          </div>
          {!rider && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-sm text-green-900">
                <strong>Note:</strong> An invitation will be sent to this email. The rider can then login at: <strong>/RiderApp</strong>
              </p>
            </div>
          )}
          <div className="space-y-2">
            <Label>Vehicle Type *</Label>
            <Select
              value={form.vehicle_type}
              onValueChange={(value) => setForm({ ...form, vehicle_type: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bike">Bike</SelectItem>
                <SelectItem value="scooter">Scooter</SelectItem>
                <SelectItem value="bicycle">Bicycle</SelectItem>
                <SelectItem value="car">Car</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Vehicle Number</Label>
            <Input
              value={form.vehicle_number}
              onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
              placeholder="Vehicle registration number"
            />
          </div>
          <div className="flex items-center justify-between">
            <Label>Active</Label>
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="w-4 h-4"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              onClick={() => saveMutation.mutate()}
              disabled={!form.name || !form.phone || saveMutation.isPending}
            >
              {rider ? 'Update' : 'Add'} Rider
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}