import React from 'react';
import { MapPin } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { savedAddressList, addressKey } from '@/lib/customerAddresses';

// Saved-address picker for checkout: one tap fills the delivery address (and
// its coordinates). Entering a new address by hand or with the map stays
// untouched — this only offers what the customer already saved.
export default function SavedAddressPicker({ user, onPick }) {
  // Older saved entries can predate the id field — key them by address text.
  const list = savedAddressList(user).map((a) => ({ ...a, key: a.id || addressKey(a) }));
  if (list.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-gray-500">Saved addresses</Label>
      <Select
        value=""
        onValueChange={(key) => {
          const picked = list.find((a) => a.key === key);
          if (picked) onPick(picked);
        }}
      >
        <SelectTrigger>
          <SelectValue placeholder="Choose a saved address" />
        </SelectTrigger>
        <SelectContent>
          {list.map((a) => (
            <SelectItem key={a.key} value={a.key}>
              <span className="flex items-center gap-2">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{a.label ? `${a.label} — ${a.address}` : a.address}</span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}