import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/dialogs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2 } from 'lucide-react';
import BranchRestaurantPicker from './BranchRestaurantPicker';

// ADMIN — CREATE BRANCH.
//
// A branch is a sub-location of ONE existing vendor: it inherits that vendor's
// menu, design, loyalty and gift cards (same parent vendor id), so nothing is
// duplicated. Two ways to fill it in:
//   • manual — type the branch's own details;
//   • import — pick an existing restaurant and copy its name, address, contact
//     and logo into the branch. That is a detail copy only: the branch serves
//     the PARENT's menu, never the source restaurant's.
// The parent can be a claimed vendor or an UNCLAIMED admin-created listing (no
// User record — the backend resolves it by PublicVendorProfile). The role check
// and every privilege live in the manageBranch function, never here.
const EMPTY = {
  branch_name: '',
  branch_store_name: '',
  address: '',
  lat: '',
  lng: '',
  branch_phone: '',
  branch_whatsapp: '',
  branch_email: '',
  branch_logo_url: '',
  branch_manager_name: '',
  branch_manager_phone: '',
};

const byName = (a, b) => a.name.localeCompare(b.name);

export default function CreateBranchDialog({ open, onOpenChange }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState('manual');
  const [vendorId, setVendorId] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [deleteSource, setDeleteSource] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  const { data: vendors = [] } = useQuery({
    queryKey: ['admin-branch-vendor-owners'],
    queryFn: () => base44.entities.User.filter({ role: 'user' }, '-created_date', 500),
    enabled: open,
    staleTime: 60 * 1000,
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ['admin-all-vendor-profiles'],
    queryFn: () => base44.entities.PublicVendorProfile.filter({}),
    enabled: open,
    staleTime: 60 * 1000,
  });

  const profileById = useMemo(() => {
    const map = new Map();
    (profiles || []).forEach((p) => {
      if (p?.vendor_id && !map.has(p.vendor_id)) map.set(p.vendor_id, p);
    });
    return map;
  }, [profiles]);

  // Parents: every vendor account (claimed) plus every unclaimed listing, which
  // has a generated vendor_id and no User row.
  const parentOptions = useMemo(() => {
    const claimedIds = new Set((vendors || []).map((u) => u.id));
    const rows = (vendors || []).map((u) => {
      const p = profileById.get(u.id);
      return {
        id: u.id,
        name: p?.vendor_store_name || u.vendor_store_name || u.full_name || u.email || u.id,
        unclaimed: false,
      };
    });
    profileById.forEach((p, profileVendorId) => {
      if (claimedIds.has(profileVendorId)) return;
      rows.push({
        id: profileVendorId,
        name: p.vendor_store_name || profileVendorId,
        unclaimed: p.claim_status === 'unclaimed' || p.is_admin_created === true,
      });
    });
    return rows.sort(byName);
  }, [vendors, profileById]);

  // Import sources: all restaurants — claimed vendors and unclaimed listings.
  const sourceOptions = useMemo(
    () =>
      Array.from(profileById.entries())
        .map(([vendorId, p]) => ({
          id: vendorId,
          name: p.vendor_store_name || vendorId,
          unclaimed: p.claim_status === 'unclaimed' || p.is_admin_created === true,
        }))
        .sort(byName),
    [profileById]
  );

  const source = sourceId ? profileById.get(sourceId) : null;
  const sourceIsUnclaimed = Boolean(source && source.claim_status === 'unclaimed');
  const canDeleteSource = sourceIsUnclaimed && sourceId && sourceId !== vendorId;

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const applySource = (id) => {
    setSourceId(id);
    setDeleteSource(false);
    const p = profileById.get(id);
    if (!p) return;
    const loc = p.vendor_location || {};
    setForm((prev) => ({
      ...prev,
      branch_name: p.vendor_store_name || prev.branch_name,
      branch_store_name: p.vendor_store_name || prev.branch_store_name,
      address: loc.address || '',
      lat: loc.lat != null ? String(loc.lat) : '',
      lng: loc.lng != null ? String(loc.lng) : '',
      branch_phone: p.vendor_phone || '',
      branch_whatsapp: p.vendor_whatsapp || '',
      branch_email: p.vendor_email || '',
      branch_logo_url: p.vendor_logo_url || '',
    }));
  };

  const close = () => {
    onOpenChange(false);
    setMode('manual');
    setForm(EMPTY);
    setVendorId('');
    setSourceId('');
    setDeleteSource(false);
  };

  const handleSubmit = async () => {
    if (!vendorId) {
      toast.error('Choose the vendor this branch belongs to.');
      return;
    }
    if (!form.branch_name.trim()) {
      toast.error('Branch name is required.');
      return;
    }

    setSaving(true);
    try {
      const res = await base44.functions.invoke('manageBranch', {
        action: 'create',
        parent_vendor_id: vendorId,
        branch_name: form.branch_name.trim(),
        branch_store_name: form.branch_store_name.trim() || form.branch_name.trim(),
        branch_location: {
          address: form.address.trim(),
          lat: Number(form.lat) || 0,
          lng: Number(form.lng) || 0,
        },
        branch_phone: form.branch_phone.trim(),
        branch_whatsapp: form.branch_whatsapp.trim(),
        branch_email: form.branch_email.trim(),
        branch_logo_url: form.branch_logo_url,
        branch_manager_name: form.branch_manager_name.trim(),
        branch_manager_phone: form.branch_manager_phone.trim(),
        ...(deleteSource && canDeleteSource ? { delete_source_vendor_id: sourceId } : {}),
      });

      const data = res?.data ?? {};
      if (data.error) throw new Error(data.error);

      queryClient.invalidateQueries({ queryKey: ['admin-all-branches'] });
      if (data.deleted_source) {
        queryClient.invalidateQueries({ queryKey: ['admin-all-vendor-profiles'] });
        queryClient.invalidateQueries({ queryKey: ['admin-vendor-profiles'] });
      }
      if (data.warning) toast.info(data.warning);
      toast.success(`Branch "${form.branch_name.trim()}" created.`);
      close();
    } catch (err) {
      toast.error(err?.message || 'Could not create the branch.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Create Branch</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={mode === 'manual' ? 'default' : 'outline'}
              onClick={() => setMode('manual')}
              disabled={saving}
            >
              Enter details
            </Button>
            <Button
              type="button"
              variant={mode === 'import' ? 'default' : 'outline'}
              onClick={() => setMode('import')}
              disabled={saving}
            >
              Import from existing restaurant
            </Button>
          </div>

          <div>
            <Label className="text-xs">Parent vendor *</Label>
            <BranchRestaurantPicker
              options={parentOptions}
              value={vendorId}
              onChange={setVendorId}
              placeholder="Choose the vendor this branch belongs to"
              disabled={saving}
            />
            {mode === 'import' && (
              <p className="mt-1 text-xs text-muted-foreground">
                The branch belongs to this vendor and serves its menu.
              </p>
            )}
          </div>

          {mode === 'import' && (
            <>
              <div>
                <Label className="text-xs">Import details from</Label>
                <BranchRestaurantPicker
                  options={sourceOptions}
                  value={sourceId}
                  onChange={applySource}
                  placeholder="Choose the restaurant to copy details from"
                  disabled={saving}
                />
              </div>

              <div className="flex items-start gap-2">
                <Checkbox
                  id="delete_source"
                  checked={deleteSource && canDeleteSource}
                  onCheckedChange={(v) => setDeleteSource(v === true)}
                  disabled={saving || !canDeleteSource}
                  className="mt-0.5"
                />
                <div>
                  <Label htmlFor="delete_source" className="text-xs">
                    Delete the source listing after import
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {!source
                      ? 'Only an unclaimed listing can be deleted.'
                      : sourceIsUnclaimed
                        ? 'Removes the unclaimed listing and its menu so no duplicate is left behind.'
                        : 'This restaurant is claimed, so it can never be deleted here.'}
                  </p>
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Branch name *</Label>
              <Input
                value={form.branch_name}
                onChange={(e) => set({ branch_name: e.target.value })}
                placeholder="e.g. Downtown Branch"
                disabled={saving}
              />
            </div>
            <div>
              <Label className="text-xs">Store name (optional)</Label>
              <Input
                value={form.branch_store_name}
                onChange={(e) => set({ branch_store_name: e.target.value })}
                placeholder="Defaults to the branch name"
                disabled={saving}
              />
            </div>
          </div>

          <div>
            <Label className="text-xs">Address</Label>
            <Input
              value={form.address}
              onChange={(e) => set({ address: e.target.value })}
              placeholder="Street, city"
              disabled={saving}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Latitude (optional)</Label>
              <Input
                value={form.lat}
                onChange={(e) => set({ lat: e.target.value })}
                placeholder="43.6532"
                disabled={saving}
              />
            </div>
            <div>
              <Label className="text-xs">Longitude (optional)</Label>
              <Input
                value={form.lng}
                onChange={(e) => set({ lng: e.target.value })}
                placeholder="-79.3832"
                disabled={saving}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Phone</Label>
              <Input
                value={form.branch_phone}
                onChange={(e) => set({ branch_phone: e.target.value })}
                disabled={saving}
              />
            </div>
            <div>
              <Label className="text-xs">WhatsApp</Label>
              <Input
                value={form.branch_whatsapp}
                onChange={(e) => set({ branch_whatsapp: e.target.value })}
                disabled={saving}
              />
            </div>
            <div>
              <Label className="text-xs">Email</Label>
              <Input
                value={form.branch_email}
                onChange={(e) => set({ branch_email: e.target.value })}
                disabled={saving}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Manager name</Label>
              <Input
                value={form.branch_manager_name}
                onChange={(e) => set({ branch_manager_name: e.target.value })}
                disabled={saving}
              />
            </div>
            <div>
              <Label className="text-xs">Manager phone</Label>
              <Input
                value={form.branch_manager_phone}
                onChange={(e) => set({ branch_manager_phone: e.target.value })}
                disabled={saving}
              />
            </div>
          </div>

          <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            A branch serves its parent vendor's menu, design, loyalty and gift cards. An imported restaurant
            only supplies this branch's name, address and contact — not its own menu. If each location needs
            its own menu, keep it a separate vendor and share loyalty with a Restaurant Group.
          </p>

          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button
              className="flex-1 bg-teal-600 hover:bg-teal-700"
              onClick={handleSubmit}
              disabled={saving}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Create Branch
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}