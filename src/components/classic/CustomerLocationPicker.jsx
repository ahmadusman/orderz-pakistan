import React, { useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { toast } from '@/lib/dialogs';

// Setting / changing the customer's own location. Shared by the "Deliver to"
// sheet and the directions pop-up so both write to the same
// useCustomerLocation store, and the header text and the map pin never diverge.

const pill = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
  borderRadius: 999, padding: '8px 14px', fontSize: 12.5, fontWeight: 700, border: 'none',
};

export default function CustomerLocationPicker({
  location, brandColor = '#2E6BE6', onDone,
}) {
  const [value, setValue] = useState('');
  const { status, locating, searching, requestLocation, searchAddress } = location;

  const useMyLocation = async () => {
    const ok = await requestLocation();
    if (ok) {
      toast.success('Delivery location updated');
      onDone?.();
    }
  };

  const submit = async () => {
    const ok = await searchAddress(value);
    if (ok) {
      setValue('');
      toast.success('Delivery location updated');
      onDone?.();
      return;
    }
    toast.error("Couldn't find that address — try a fuller one.");
  };

  return (
    <div>
      {status === 'denied' && (
        <p className="mb-2 text-[12.5px] leading-snug text-slate-600">
          Location is off, so we can’t detect it. Enter your address instead.
        </p>
      )}
      {status === 'locating' && (
        <p className="mb-2 text-[12.5px] leading-snug text-slate-500">Finding your location…</p>
      )}

      <button
        type="button"
        onClick={useMyLocation}
        disabled={locating}
        style={{ ...pill, background: brandColor, color: '#fff', width: '100%', opacity: locating ? 0.6 : 1 }}
      >
        <MapPin size={14} />
        {locating ? 'Locating…' : 'Use my current location'}
      </button>

      <div className="my-3 flex items-center gap-2">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">or enter it</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          placeholder="Street, city"
          aria-label="Delivery address"
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-slate-400"
        />
        <button
          type="button"
          onClick={submit}
          disabled={searching || !value.trim()}
          style={{
            ...pill,
            background: '#fff',
            color: '#334155',
            border: '1px solid #e2e8f0',
            opacity: searching || !value.trim() ? 0.5 : 1,
          }}
        >
          <Search size={13} />
          {searching ? '…' : 'Save'}
        </button>
      </div>
    </div>
  );
}