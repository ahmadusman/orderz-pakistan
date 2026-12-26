import React, { useState } from 'react';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2 } from 'lucide-react';
import ProfileAddressDialog from './ProfileAddressDialog';
import {
  MAX_SAVED_ADDRESSES, mergeAddressList, removeAddressFromList, saveSavedAddresses,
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

// "Saved addresses" — the Add button is a pill at the top; each saved address
// shows as plain text with a delete button in front. (Same
// User.customer_delivery_addresses list the checkout picker reads.)
export default function ProfileAddressesSection({ addresses = [], onChange }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const persist = async (next) => {
    setSaving(true);
    try {
      const saved = await saveSavedAddresses(next);
      onChange?.(saved);
      return true;
    } catch (e) {
      toast.error(e?.message || 'Could not save. Please try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveEntry = async (entry) => {
    const next = mergeAddressList(addresses, entry);
    if (await persist(next)) {
      setDialogOpen(false);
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

  const atLimit = addresses.length >= MAX_SAVED_ADDRESSES;

  return (
    <section className="p-4 sm:p-5" style={cardStyle}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold" style={{ color: 'var(--of-color-text)' }}>Saved addresses</h2>
        {/* Add pill at the top of the box */}
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          disabled={atLimit}
          className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold disabled:opacity-40"
          style={{ background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          Add address
        </button>
      </div>

      {atLimit && (
        <p className="text-[11px] mt-1" style={{ color: 'var(--of-color-text-muted)' }}>
          You've saved the maximum of {MAX_SAVED_ADDRESSES}. Delete one to add another.
        </p>
      )}

      <div className="mt-3 space-y-2">
        {addresses.length === 0 ? (
          <div className="px-3 py-6 text-center text-sm" style={{ ...rowStyle, color: 'var(--of-color-text-muted)' }}>
            No saved addresses yet.
          </div>
        ) : (
          addresses.map((address) => (
            <div key={address.id} className="p-3 flex items-center gap-3" style={rowStyle}>
              <button
                type="button"
                onClick={() => remove(address)}
                disabled={saving}
                aria-label="Delete address"
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 disabled:opacity-40"
                style={{ background: 'color-mix(in srgb, var(--of-color-danger, #dc2626) 12%, transparent)', color: 'var(--of-color-danger, #dc2626)' }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {address.label && <p className="text-sm font-semibold truncate" style={{ color: 'var(--of-color-text)' }}>{address.label}</p>}
                  {address.is_default && <Badge variant="secondary" className="text-[10px]">Default</Badge>}
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'var(--of-color-text-muted)' }}>{address.address}</p>
              </div>
            </div>
          ))
        )}
      </div>

      <ProfileAddressDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={null}
        onSave={saveEntry}
        saving={saving}
      />
    </section>
  );
}