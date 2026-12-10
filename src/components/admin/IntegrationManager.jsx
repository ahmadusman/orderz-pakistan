import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Plus, Pencil, Trash2, Upload, GripVertical, Boxes } from 'lucide-react';

// Only integrations that are live and working belong here. Adding an entry
// before the integration actually ships is a false capability claim.
const DEFAULTS = [
  { name: 'WhatsApp', slug: 'whatsapp', color: '#25D366' },
  { name: 'Google Maps', slug: 'googlemaps', color: '#4285F4' },
  { name: 'Google Drive', slug: 'googledrive', color: '#1FA463' },
];

export default function IntegrationManager() {
  const queryClient = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', slug: '', color: '#3B82F6', logo_url: '', is_active: true, sort_order: 0 });
  const [uploading, setUploading] = useState(false);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['integration-items'],
    queryFn: async () => {
      const res = await base44.entities.IntegrationItem.list('sort_order', 200);
      return res;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({ id, data }) => {
      if (id) return base44.entities.IntegrationItem.update(id, data);
      return base44.entities.IntegrationItem.create(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['integration-items'] });
      queryClient.invalidateQueries({ queryKey: ['landing-integrations'] });
      setShowDialog(false);
      setEditing(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.IntegrationItem.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['integration-items'] });
      queryClient.invalidateQueries({ queryKey: ['landing-integrations'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }) => base44.entities.IntegrationItem.update(id, { is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['integration-items'] });
      queryClient.invalidateQueries({ queryKey: ['landing-integrations'] });
    },
  });

  const seedDefaults = async () => {
    for (let i = 0; i < DEFAULTS.length; i++) {
      const d = DEFAULTS[i];
      const exists = items.find(it => it.name.toLowerCase() === d.name.toLowerCase());
      if (!exists) {
        await base44.entities.IntegrationItem.create({ ...d, is_active: true, sort_order: i });
      }
    }
    queryClient.invalidateQueries({ queryKey: ['integration-items'] });
    queryClient.invalidateQueries({ queryKey: ['landing-integrations'] });
  };

  const openNew = () => {
    setEditing(null);
    setForm({ name: '', slug: '', color: '#3B82F6', logo_url: '', is_active: true, sort_order: items.length });
    setShowDialog(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      name: item.name || '',
      slug: item.slug || '',
      color: item.color || '#3B82F6',
      logo_url: item.logo_url || '',
      is_active: item.is_active !== false,
      sort_order: item.sort_order || 0,
    });
    setShowDialog(true);
  };

  const handleSave = () => {
    if (!form.name.trim()) return;
    saveMutation.mutate({ id: editing?.id, data: form });
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setForm(prev => ({ ...prev, logo_url: file_url }));
    } catch (err) {
      toast.error('Upload failed: ' + err.message);
    }
    setUploading(false);
  };

  const activeCount = items.filter(i => i.is_active !== false).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Boxes className="w-5 h-5 text-blue-600" /> Integration Logos
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Manage the "Integrates with everything you use" section on the landing page. {items.length} items, {activeCount} active.
          </p>
        </div>
        <div className="flex gap-2">
          {items.length === 0 && (
            <Button variant="outline" onClick={seedDefaults} className="text-sm">
              Load Defaults
            </Button>
          )}
          <Button onClick={openNew} className="bg-blue-600 hover:bg-blue-700">
            <Plus className="w-4 h-4 mr-1" /> Add Integration
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 shadow-sm border border-gray-100 text-center">
          <Boxes className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p className="text-gray-800 font-semibold">No integrations yet</p>
          <p className="text-gray-400 text-sm mt-1 mb-4">Add your first integration or load the default set.</p>
          <Button onClick={seedDefaults} variant="outline">Load Default Integrations</Button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map((item) => (
            <div key={item.id} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 hover:border-blue-200 transition flex items-center gap-3">
              <GripVertical className="w-4 h-4 text-gray-300 flex-shrink-0" />
              <LogoPreview item={item} size={40} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 text-sm truncate">{item.name}</p>
                <div className="flex items-center gap-2 mt-1">
                  {item.is_active === false
                    ? <Badge className="bg-gray-300 text-xs">Hidden</Badge>
                    : <Badge className="bg-green-500 text-xs">Active</Badge>}
                  {item.slug && <span className="text-xs text-gray-400 truncate">{item.slug}</span>}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <button onClick={() => openEdit(item)} className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 hover:bg-blue-100 transition">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={async () => { if (await confirmDialog({ title: 'Delete?', body: `Delete "${item.name}"?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) deleteMutation.mutate(item.id); }}
                  className="w-7 h-7 rounded-lg bg-red-50 flex items-center justify-center text-red-500 hover:bg-red-100 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={showDialog} onOpenChange={(v) => { setShowDialog(v); if (!v) setEditing(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Integration' : 'Add Integration'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-4">
              <LogoPreview item={form} size={56} />
              <div className="flex-1">
                <Label className="text-xs">Live preview</Label>
                <p className="text-xs text-gray-400">Logo shows custom upload, slug icon, or first-letter badge.</p>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Name *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. DoorDash" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Color</Label>
                <div className="flex gap-2">
                  <Input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="w-12 h-9 p-1" />
                  <Input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Sort Order</Label>
                <Input type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Icon Slug (optional)</Label>
              <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="e.g. doordash (from simpleicons.org)" />
              <p className="text-xs text-gray-400">Auto-fetches the official logo. Leave empty to use custom logo or initial badge.</p>
            </div>
            <div className="space-y-2">
              <Label>Custom Logo (optional)</Label>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center bg-gray-50 overflow-hidden">
                  {form.logo_url ? <img src={form.logo_url} alt="logo" className="w-full h-full object-contain" /> : <span className="text-gray-400 text-xs">None</span>}
                </div>
                <Input type="file" accept="image/*" onChange={handleUpload} disabled={uploading} className="flex-1" />
                {uploading && <Loader2 className="w-4 h-4 animate-spin text-blue-500" />}
              </div>
              <p className="text-xs text-gray-400">Overrides the slug icon if set.</p>
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <Label className="cursor-pointer">Show on landing page</Label>
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saveMutation.isPending || !form.name.trim()} className="bg-blue-600 hover:bg-blue-700">
              {saveMutation.isPending ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" />Saving...</> : editing ? 'Save Changes' : 'Add Integration'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LogoPreview({ item, size = 40 }) {
  const [broken, setBroken] = useState(false);
  const s = size;
  if (item.logo_url) {
    return (
      <div className="rounded-lg flex-shrink-0 overflow-hidden flex items-center justify-center bg-gray-50" style={{ width: s, height: s }}>
        <img src={item.logo_url} alt={item.name} className="w-full h-full object-contain" />
      </div>
    );
  }
  if (item.slug && !broken) {
    return (
      <div className="rounded-lg flex-shrink-0 flex items-center justify-center bg-white border border-gray-100" style={{ width: s, height: s }}>
        <img
          src={`https://cdn.simpleicons.org/${item.slug}/${(item.color || '#3B82F6').replace('#', '')}`}
          alt={item.name}
          className="object-contain"
          style={{ width: s * 0.6, height: s * 0.6 }}
          onError={() => setBroken(true)}
        />
      </div>
    );
  }
  return (
    <div
      className="rounded-lg flex items-center justify-center text-white font-bold flex-shrink-0"
      style={{ width: s, height: s, backgroundColor: item.color || '#3B82F6', fontSize: s * 0.4 }}
    >
      {(item.name || '?').charAt(0)}
    </div>
  );
}