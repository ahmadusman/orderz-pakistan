import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Image as ImageIcon } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { confirmDialog, toast } from '@/lib/dialogs';
import BannerRow from '@/components/design/sections/BannerRow';


// Banners — the vendor's own images in the Classic Design 1 banner band (below
// Deals & Offers). A banner is a real record (Banner entity), not a design
// setting: it goes live when saved and does not wait for Publish. Each can link
// to one menu item, which is what a tap opens.
const newRow = (orientation) => ({
  key: `new-${Math.random().toString(36).slice(2)}`,
  orientation,
  image_url: '',
  product_id: '',
  is_active: true,
});

const toRow = (b, orientation) => ({
  key: b.id,
  id: b.id,
  orientation,
  image_url: b.image_url || '',
  product_id: b.product_id || '',
  is_active: b.is_active !== false,
});

export default function BannersSection({ vendorId, menuItems = [], orientation = 'horizontal' }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  // Filled once from the server: a background refetch must never overwrite what
  // the vendor is editing (the same wipe that bit the Deals editor).
  const loadedRef = useRef(false);

  const { data, isLoading } = useQuery({
    queryKey: ['vendor-banners-admin', vendorId],
    queryFn: () => base44.entities.Banner.filter({ vendor_id: vendorId }, 'sort_order', 100),
    enabled: !!vendorId,
  });

  useEffect(() => {
    if (loadedRef.current || !Array.isArray(data)) return;
    loadedRef.current = true;
    setRows(data.map((b) => toRow(b, orientation)));
  }, [data, orientation]);

  if (!vendorId) return null;

  const patch = (i, changes) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...changes } : r)));
  const move = (i, dir) => setRows((prev) => {
    const next = [...prev];
    const j = i + dir;
    if (j < 0 || j >= next.length) return prev;
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  // Deleted on the server AT ONCE. Holding the delete back until "Save banners"
  // is what lost it: the row disappeared from the list, the vendor moved to
  // another section, and the banner was still on the menu when they came back —
  // and with every banner deleted the save bailed out for want of an image.
  const remove = async (i) => {
    const row = rows[i];
    // A row that was never saved has nothing on the server to delete.
    if (!row.id) return setRows((prev) => prev.filter((_, idx) => idx !== i));
    const ok = await confirmDialog({
      title: 'Delete this banner?',
      body: 'It is removed from the banner band straight away.',
      tone: 'danger',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
    });
    if (!ok) return;
    try {
      await base44.entities.Banner.delete(row.id);
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      await queryClient.invalidateQueries({ queryKey: ['vendor-banners-admin', vendorId] });
      await queryClient.invalidateQueries({ queryKey: ['vendor-banners', vendorId] });
      toast.success('Banner deleted');
    } catch {
      toast.error('Could not delete the banner');
    }
  };

  const save = async () => {
    // A banner needs its image. Rows without one stay on screen so the vendor
    // can finish them; everything else saves.
    const kept = rows.filter((r) => r.image_url);
    if (!kept.length) return toast.error(rows.length ? 'Upload a banner image first' : 'Add a banner first');
    setSaving(true);
    try {
      await Promise.all(kept.map((r, i) => {
        const payload = {
          image_url: r.image_url,
          product_id: r.product_id || '',
          is_active: r.is_active !== false,
          sort_order: i,
        };
        return r.id
          ? base44.entities.Banner.update(r.id, payload)
          : base44.entities.Banner.create({ ...payload, vendor_id: vendorId });
      }));
      // Re-read so the new banners carry their real ids — without this, saving
      // again would duplicate every row added in this session.
      const fresh = await base44.entities.Banner.filter({ vendor_id: vendorId }, 'sort_order', 100);
      if (Array.isArray(fresh)) setRows(fresh.map((b) => toRow(b, orientation)));
      await queryClient.invalidateQueries({ queryKey: ['vendor-banners-admin', vendorId] });
      await queryClient.invalidateQueries({ queryKey: ['vendor-banners', vendorId] });
      if (kept.length < rows.length) {
        toast.error('Saved — banners without an image were skipped');
      } else {
        toast.success('Banners saved');
      }
    } catch {
      toast.error('Could not save your banners');
    }
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ImageIcon className="w-4 h-4" /> Banners</CardTitle>
          <CardDescription>
            The banner band on the Classic Design 1 phone menu, under Deals &amp; Offers. Upload an image, and
            optionally pick the product it opens. The band hides itself when no banner is switched on.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading && <p className="text-sm text-muted-foreground">Loading your banners…</p>}
          {!isLoading && rows.length === 0 && (
            <p className="text-sm text-muted-foreground">No banners yet. Add one to fill the band.</p>
          )}
          {rows.map((row, i) => (
            <BannerRow
              key={row.key}
              banner={row}
              products={menuItems}
              onChange={(changes) => patch(i, changes)}
              onRemove={() => remove(i)}
              onMoveUp={() => move(i, -1)}
              onMoveDown={() => move(i, 1)}
              isFirst={i === 0}
              isLast={i === rows.length - 1}
            />
          ))}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={isLoading} onClick={() => setRows((prev) => [...prev, newRow(orientation)])}>
              <Plus className="w-4 h-4 mr-1.5" /> Add banner
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={saving} className="ml-auto">
              {saving ? 'Saving...' : 'Save banners'}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Layout (wide carousel or portrait row) is chosen in Layout → Classic design, so the change is
            previewed on the phone before you publish.
          </p>
        </CardContent>
      </Card>

    </div>
  );
}