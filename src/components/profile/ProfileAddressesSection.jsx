import React, { useState } from 'react';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MapPin, Plus, Pencil, Trash2, Check } from 'lucide-react';
import ProfileAddressDialog from './ProfileAddressDialog';
import {
  MAX_SAVED_ADDRESSES, mergeAddressList, removeAddressFromList, setDefaultInList, saveSavedAddresses,
} from '@/lib/customerAddresses';

const cardStyle = {
  background: 'var(--of-color-card)',
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 18,
};

const rowStyle = {
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 14,
  background: 'var(--of-color-card)',
};

// "Saved addresses" — the same User.customer_delivery_addresses list the
// checkout picker reads, capped at the newest five by the shared rule.
export default function ProfileAddressesSection({ addresses = [], onChange }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const persist = async (next) => {
    setSaving(true);
    try {
      const saved = await saveSavedAddresses(next);
      onChange?.(saved);
      return true;
    } catch (e) {
      toast.error(e?.message || 'Could not save this address. Please try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveEntry = async (entry) => {
    const next = mergeAddressList(addresses, { ...entry, is_default: editing?.is_default ?? entry.is_default });
    if (await persist(next)) {
      setDialogOpen(false);
      setEditing(null);
      toast.success('Address saved');
    }
  };

  const remove = async (address) => {
    const confirmed = await confirmDialog({
      title: 'Delete this address?',
      body: address.address,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!confirmed) return;
    if (await persist(removeAddressFromList(addresses, address.id))) toast.success('Address deleted');
  };

  const makeDefault = async (address) => {
    if (address.is_default) return;
    if (await persist(setDefaultInList(addresses, address.id))) toast.success('Default address updated');
  };

  return (
    <section className="p-4 sm:p-5" style={cardStyle}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold" style={{ color: 'var(--of-color-text)' }}>Saved addresses</h2>
        <span className="text-[11px] font-semibold" style={{ color: 'var(--of-color-text-muted)' }}>
          {addresses.length}/{MAX_SAVED_ADDRESSES}
        </span>
      </div>
      <p className="text-xs mt-0.5" style={{ color: 'var(--of-color-text-muted)' }}>
        We keep your 5 most recent addresses.
      </p>

      <div className="mt-4 space-y-2">
        {addresses.length === 0 && (
          <div className="px-3 py-6 text-center text-sm" style={{ ...rowStyle, color: 'var(--of-color-text-muted)' }}>
            No saved addresses yet — add the one you order to most.
          </div>
        )}

        {addresses.map((address) => (
          <div key={address.id} className="p-3 flex items-start gap-3" style={rowStyle}>
            <span
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
              style={{ background: 'color-mix(in srgb, var(--of-color-primary) 12%, transparent)', color: 'var(--of-color-primary)' }}
            >
              <MapPin className="w-4 h-4" />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-bold truncate" style={{ color: 'var(--of-color-text)' }}>{address.label || 'Address'}</p>
                {address.is_default && <Badge variant="secondary" className="text-[10px]">Default</Badge>}
              </div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--of-color-text-muted)' }}>{address.address}</p>

              <div className="flex items-center gap-1 mt-2">
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => { setEditing(address); setDialogOpen(true); }}>
                  <Pencil className="w-3.5 h-3.5 mr-1" />Edit
                </Button>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => remove(address)} disabled={saving}>
                  <Trash2 className="w-3.5 h-3.5 mr-1" />Delete
                </Button>
                {!address.is_default && (
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => makeDefault(address)} disabled={saving}>
                    <Check className="w-3.5 h-3.5 mr-1" />Set default
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Button
        variant="outline"
        onClick={() => { setEditing(null); setDialogOpen(true); }}
        disabled={addresses.length >= MAX_SAVED_ADDRESSES}
        className="mt-4 w-full"
      >
        <Plus className="w-4 h-4 mr-2" />
        {addresses.length >= MAX_SAVED_ADDRESSES ? 'Remove one to add another' : 'Add address'}
      </Button>

      <ProfileAddressDialog
        open={dialogOpen}
        onOpenChange={(next) => { setDialogOpen(next); if (!next) setEditing(null); }}
        initial={editing}
        onSave={saveEntry}
        saving={saving}
      />
    </section>
  );
}