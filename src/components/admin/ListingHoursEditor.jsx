import React from 'react';
import { Plus, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { DAYS } from '@/lib/storeSettingsConstants';

// Daywise store-hours editor for an admin-created (unclaimed) listing. A day can
// hold several blocks (e.g. 10:00–12:00, then 14:00–20:00) for places that close
// between services. It writes the shape the customer menu, the open-now badge and
// order validation read from PublicVendorProfile.vendor_operating_hours:
//   { monday: { open: '10:00', close: '12:00', is_closed: false,
//               windows: [{ open: '10:00', close: '12:00' },
//                         { open: '14:00', close: '20:00' }] } }
// `open`/`close` are kept in step with the first block for older readers.

const DEFAULT_BLOCK = { open: '09:00', close: '22:00' };

function blocksOf(entry) {
  const list = Array.isArray(entry?.windows) ? entry.windows.filter((w) => w && w.open && w.close) : [];
  if (list.length) return list.map((w) => ({ open: w.open, close: w.close }));
  return [{ open: entry?.open || DEFAULT_BLOCK.open, close: entry?.close || DEFAULT_BLOCK.close }];
}

export default function ListingHoursEditor({ value, onChange, timezone }) {
  const hours = value && typeof value === 'object' ? value : {};

  const writeDay = (day, blocks, isClosed) => {
    const first = blocks[0] || DEFAULT_BLOCK;
    onChange({
      ...hours,
      [day]: {
        ...(hours[day] || {}),
        is_closed: !!isClosed,
        windows: blocks,
        open: first.open,
        close: first.close,
      },
    });
  };

  const setBlock = (day, index, patch) => {
    const entry = hours[day] || {};
    const blocks = blocksOf(entry).map((b, i) => (i === index ? { ...b, ...patch } : b));
    writeDay(day, blocks, entry.is_closed);
  };

  const addBlock = (day) => {
    const entry = hours[day] || {};
    const blocks = blocksOf(entry);
    const last = blocks[blocks.length - 1];
    // Default the new block to a fresh window after the last one ends.
    const [h] = String(last.close || DEFAULT_BLOCK.close).split(':').map(Number);
    const open = `${String(Math.min(23, (Number.isNaN(h) ? 9 : h) + 2)).padStart(2, '0')}:00`;
    const close = `${String(Math.min(23, (Number.isNaN(h) ? 9 : h) + 6)).padStart(2, '0')}:00`;
    writeDay(day, [...blocks, { open, close }], entry.is_closed);
  };

  const removeBlock = (day, index) => {
    const entry = hours[day] || {};
    const blocks = blocksOf(entry).filter((_, i) => i !== index);
    writeDay(day, blocks, entry.is_closed);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>Store Hours</Label>
        {timezone && <span className="text-xs text-gray-500">{timezone.replace(/_/g, ' ')}</span>}
      </div>

      <div className="border rounded-lg divide-y">
        {DAYS.map((day) => {
          const entry = hours[day] || {};
          const blocks = blocksOf(entry);
          const isClosed = !!entry.is_closed;

          return (
            <div key={day} className="px-3 py-2 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-24 text-sm capitalize">{day}</span>
                <Switch
                  checked={!isClosed}
                  onCheckedChange={(checked) => writeDay(day, blocks, !checked)}
                />
                <span className="text-sm text-gray-500">{isClosed ? 'Closed' : 'Open'}</span>
              </div>

              {!isClosed && (
                <div className="pl-[104px] space-y-2">
                  {blocks.map((block, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        type="time"
                        aria-label={`${day} block ${i + 1} opening time`}
                        className="h-8 w-[104px]"
                        value={block.open}
                        onChange={(e) => setBlock(day, i, { open: e.target.value })}
                      />
                      <span className="text-sm text-gray-400">–</span>
                      <Input
                        type="time"
                        aria-label={`${day} block ${i + 1} closing time`}
                        className="h-8 w-[104px]"
                        value={block.close}
                        onChange={(e) => setBlock(day, i, { close: e.target.value })}
                      />
                      {blocks.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-gray-400 hover:text-red-600"
                          aria-label={`Remove ${day} block ${i + 1}`}
                          onClick={() => removeBlock(day, i)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-gray-600"
                    onClick={() => addBlock(day)}
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Add hours
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-gray-500">
        Add a second block when the store closes and reopens the same day. Shown on the public menu.
      </p>
    </div>
  );
}