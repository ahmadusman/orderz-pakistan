import React, { useEffect, useState } from 'react';
import useCustomerLocation, { geocodeAddressText } from '@/hooks/useCustomerLocation';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Navigation } from 'lucide-react';

const fieldStyle = { background: 'var(--of-color-card)', color: 'var(--of-color-text)' };

// Add / edit one saved address. The picker is the web menu's own location
// picker hook (geolocation + address search), so a saved address carries the
// same coordinates the delivery-zone check needs at checkout.
export default function ProfileAddressDialog({ open, onOpenChange, initial, onSave, saving }) {
  const fill = useCustomerLocation({ auto: false });
  const [form, setForm] = useState({ label: 'Home', address: '', lat: null, lng: null });

  useEffect(() => {
    if (!open) return;
    setForm({
      label: initial?.label || 'Home',
      address: initial?.address || '',
      lat: typeof initial?.lat === 'number' ? initial.lat : null,
      lng: typeof initial?.lng === 'number' ? initial.lng : null,
    });
  }, [open, initial?.id, initial?.label, initial?.address, initial?.lat, initial?.lng]);

  // Geolocation/search resolves asynchronously inside the hook — adopt the pin
  // once it lands, without overwriting text the customer has since typed.
  useEffect(() => {
    const address = fill.address || '';
    if (!address) return;
    setForm((f) => (f.address.trim() ? f : {
      ...f,
      address,
      lat: fill.coords?.lat ?? null,
      lng: fill.coords?.lng ?? null,
    }));
  }, [fill.address, fill.coords?.lat, fill.coords?.lng]);

  // Clearing the text lets the effect above adopt the geolocated address as soon
  // as the hook has it.
  const useMyLocation = async () => {
    setForm((f) => ({ ...f, address: '', lat: null, lng: null }));
    await fill.requestLocation();
  };

  const submit = async () => {
    const text = form.address.trim();
    if (!text) return;
    let { lat, lng } = form;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      const geo = await geocodeAddressText(text);
      if (geo) { lat = geo.lat; lng = geo.lng; }
    }
    onSave?.({ label: form.label.trim() || 'Address', address: text, lat, lng });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit address' : 'Add address'}</DialogTitle>
          <DialogDescription>Where should we deliver your orders?</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label htmlFor="address-label" className="text-xs">Label</Label>
            <Input
              id="address-label"
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="Home, Work…"
              style={fieldStyle}
            />
          </div>
          <div>
            <Label htmlFor="address-text" className="text-xs">Address</Label>
            <Textarea
              id="address-text"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value, lat: null, lng: null }))}
              placeholder="Building, street, city"
              rows={3}
              style={fieldStyle}
            />
          </div>
          <Button variant="outline" size="sm" onClick={useMyLocation} disabled={fill.locating} className="w-full">
            <Navigation className="w-4 h-4 mr-2" />
            {fill.locating ? 'Getting your location…' : 'Use my current location'}
          </Button>
        </div>

        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={() => onOpenChange?.(false)} disabled={saving}>Cancel</Button>
          <Button
            onClick={submit}
            disabled={saving || !form.address.trim()}
            style={{ background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)' }}
          >
            {saving ? 'Saving…' : 'Save address'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}