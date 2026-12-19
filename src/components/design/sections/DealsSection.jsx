import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Tag } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import DealRow from '@/components/design/sections/DealRow';
import { fetchVendorCategories, fetchVendorMenuItems } from '@/lib/menuPickerData';

// Deals & offers — the vendor's own promotions (VendorDeal). Each deal FEATURES
// one of the vendor's menu items: the card shows the product's photo under the
// brand-gradient band, the eyebrow/headline sit on the band (the product name
// stands in when both are empty), and tapping the card opens that product.
// Discounted dishes appear in the same band automatically, so there is nothing
// to add here for those — set a discount on the item in Menu instead.
//
// Deals are live records, not design settings: they are saved on their own and
// do not wait for Publish.
const newRow = () => ({
  key: `new-${Math.random().toString(36).slice(2)}`,
  product_id: '',
  eyebrow: '',
  headline: '',
  image_url: '',
  is_active: true,
});

const toRow = (d) => ({
  key: d.id,
  id: d.id,
  product_id: d.product_id || '',
  eyebrow: d.eyebrow || '',
  headline: d.headline || '',
  image_url: d.image_url || '',
  is_active: d.is_active !== false,
});

export default function DealsSection({ vendorId, menuItems = [] }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState([]);
  const [removedIds, setRemovedIds] = useState([]);
  const [saving, setSaving] = useState(false);
  // The list is filled from the server ONCE. A background refetch must never
  // overwrite what the vendor is typing — that silently wiped a half-written
  // deal and then refused the save.
  const loadedRef = useRef(false);

  const { data, isLoading } = useQuery({
    queryKey: ['vendor-deals-admin', vendorId],
    queryFn: () => base44.entities.VendorDeal.filter({ vendor_id: vendorId }, 'sort_order', 100),
    enabled: !!vendorId,
  });

  // The picker must offer EVERY product in EVERY category. The list the studio
  // shares with the phone preview is a 20-row page of available items, so this
  // section reads its own complete set (all pages, no availability filter) plus
  // the full category list for grouping. The shared list is only a fallback for
  // the moment before the full read lands.
  const { data: pickerItems = [] } = useQuery({
    queryKey: ['deals-picker-menu-items', vendorId],
    queryFn: () => fetchVendorMenuItems(vendorId),
    enabled: !!vendorId,
  });
  const { data: pickerCategories = [] } = useQuery({
    queryKey: ['deals-picker-categories', vendorId],
    queryFn: () => fetchVendorCategories(vendorId),
    enabled: !!vendorId,
  });
  const products = pickerItems.length ? pickerItems : menuItems;

  useEffect(() => {
    if (loadedRef.current || !Array.isArray(data)) return;
    loadedRef.current = true;
    setRows(data.map(toRow));
  }, [data]);

  if (!vendorId) return null;

  const patch = (i, changes) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...changes } : r)));
  const move = (i, dir) => setRows((prev) => {
    const next = [...prev];
    const j = i + dir;
    if (j < 0 || j >= next.length) return prev;
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const remove = (i) => {
    const row = rows[i];
    if (row.id) setRemovedIds((prev) => [...prev, row.id]);
    setRows((prev) => prev.filter((_, idx) => idx !== i));
  };

  const save = async () => {
    // A deal features a product (required). Rows still missing one are kept on
    // screen so the vendor can finish them, and the rest save.
    const kept = rows.filter((r) => r.product_id);
    if (!kept.length) return toast.error('Pick a product for this deal');
    setSaving(true);
    try {
      await Promise.all(kept.map((r, i) => {
        const payload = {
          product_id: r.product_id,
          eyebrow: (r.eyebrow || '').trim(),
          headline: (r.headline || '').trim(),
          image_url: r.image_url || '',
          is_active: r.is_active !== false,
          sort_order: i,
        };
        return r.id
          ? base44.entities.VendorDeal.update(r.id, payload)
          : base44.entities.VendorDeal.create({ ...payload, vendor_id: vendorId });
      }));
      if (removedIds.length) await Promise.all(removedIds.map((id) => base44.entities.VendorDeal.delete(id)));
      setRemovedIds([]);
      // Re-read so the new deals carry their real ids — without this, saving a
      // second time would create duplicates of every row added in this session.
      const fresh = await base44.entities.VendorDeal.filter({ vendor_id: vendorId }, 'sort_order', 100);
      if (Array.isArray(fresh)) setRows(fresh.map(toRow));
      await queryClient.invalidateQueries({ queryKey: ['vendor-deals-admin', vendorId] });
      await queryClient.invalidateQueries({ queryKey: ['vendor-deals', vendorId] });
      if (kept.length < rows.length) {
        toast.error('Saved — deals without a product were skipped');
      } else {
        toast.success('Deals saved');
      }
    } catch {
      toast.error('Could not save your deals');
    }
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Tag className="w-4 h-4" /> Deals &amp; offers</CardTitle>
          <CardDescription>
            Features shown in the Deals band of the Classic Design 1 phone menu. Pick a product to feature, then add
            an optional eyebrow and headline. Discounted menu items appear there automatically — set those from Menu.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* The editor waits for the list to arrive: adding a deal mid-load let
              the incoming list overwrite it. */}
          {isLoading && <p className="text-sm text-muted-foreground">Loading your deals…</p>}
          {!isLoading && rows.length === 0 && (
            <p className="text-sm text-muted-foreground">No deals yet. Add one to fill the band.</p>
          )}
          {rows.map((row, i) => (
            <DealRow
              key={row.key}
              deal={row}
              products={products}
              categories={pickerCategories}
              onChange={(changes) => patch(i, changes)}
              onRemove={() => remove(i)}
              onMoveUp={() => move(i, -1)}
              onMoveDown={() => move(i, 1)}
              isFirst={i === 0}
              isLast={i === rows.length - 1}
            />
          ))}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={isLoading} onClick={() => setRows((prev) => [...prev, newRow()])}>
              <Plus className="w-4 h-4 mr-1.5" /> Add deal
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={saving} className="ml-auto">
              {saving ? 'Saving...' : 'Save deals'}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Deals go live as soon as you save — publishing is not required. The band only appears on the Classic
            template with the Design 1 style selected, and hides itself when there is nothing to show.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}