import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { PLANS } from '@/lib/plans';
import { trademarkWarnings } from '@/lib/trademarkBlocklist';
import TemplateEditorForm from './TemplateEditorForm';
import OverlayEditorForm from './OverlayEditorForm';
import TemplatePreview from './TemplatePreview';
import CaptureVendorDialog from './CaptureVendorDialog';
import { Camera, AlertTriangle, RotateCcw } from 'lucide-react';

const CATEGORIES = [
  { id: 'popular', name: 'Popular Palettes' },
  { id: 'regional', name: 'Regional Cuisines' },
  { id: 'seasonal', name: 'Seasonal & Occasions' },
  { id: 'business', name: 'Business Types' },
  { id: 'general', name: 'General Themes' },
  { id: 'palettes', name: 'Colour Palettes' },
  { id: 'islamic', name: 'Islamic Occasions' },
  { id: 'pakistan', name: 'Pakistan' },
  { id: 'canada', name: 'Canada' },
  { id: 'family', name: 'Family Days' },
];
const MARKETS = [{ id: 'both', name: 'Both' }, { id: 'canada', name: 'Canada' }, { id: 'pakistan', name: 'Pakistan' }];

export default function TemplateEditorDialog({ open, onClose, template, onSaved }) {
  const [tab, setTab] = useState('design');
  const [form, setForm] = useState({ name: '', description: '', category: 'general', market: 'both', cuisine_tags: [], plan_requirement: '', sort_order: 0, seasonal_window: { enabled: false, start: '', end: '' }, template_type: 'theme' });
  const [config, setConfig] = useState({});
  const [previewColors, setPreviewColors] = useState([]);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [versions, setVersions] = useState([]);

  useEffect(() => {
    if (!open) return;
    if (template) {
      setForm({
        name: template.name || '', description: template.description || '',
        category: template.category || 'general', market: template.market || 'both',
        cuisine_tags: template.cuisine_tags || [], plan_requirement: template.plan_requirement || '',
        sort_order: template.sort_order || 0, seasonal_window: template.seasonal_window || { enabled: false, start: '', end: '' },
        template_type: template.template_type || 'theme',
      });
      setConfig(template.config || {});
      setPreviewColors(template.preview_colors || []);
      setVersions(template.versions || []);
    } else {
      setForm({ name: '', description: '', category: 'general', market: 'both', cuisine_tags: [], plan_requirement: '', sort_order: 0, seasonal_window: { enabled: false, start: '', end: '' }, template_type: 'theme' });
      setConfig({}); setPreviewColors([]); setVersions([]);
    }
    setTab('design');
  }, [open, template]);

  const tmWarns = trademarkWarnings({ name: form.name, description: form.description });

  const save = async (publish = false) => {
    if (!form.name.trim()) { toast.error('A name is required'); return; }
    setSaving(true);
    try {
      const res = await base44.functions.invoke('manageDesignTemplate', {
        action: 'save',
        id: template?.id || undefined,
        template_type: form.template_type,
        name: form.name, description: form.description, category: form.category,
        market: form.market, cuisine_tags: form.cuisine_tags, plan_requirement: form.plan_requirement || null,
        sort_order: form.sort_order, seasonal_window: form.seasonal_window, preview_colors: previewColors,
        config,
      });
      if (res.data.error) { toast.error(res.data.error); setSaving(false); return; }
      if (res.data.warnings?.length) toast.info(`${res.data.warnings.length} validation warning(s) — see the form.`);
      if (publish) {
        await base44.functions.invoke('manageDesignTemplate', { action: 'publish', id: res.data.template.id });
        toast.success('Saved and published');
      } else {
        toast.success(template ? 'Draft saved' : 'Template created as draft');
      }
      onSaved();
      onClose();
    } catch (e) { toast.error(e?.response?.data?.error || 'Save failed'); }
    setSaving(false);
  };

  const restoreVersion = async (v) => {
    try {
      await base44.functions.invoke('manageDesignTemplate', { action: 'restore_version', id: template.id, version: v.version });
      setConfig(v.config || {});
      toast.success(`Restored version ${v.version} to draft — review and publish to make it live`);
    } catch (e) { toast.error('Restore failed'); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-6xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{template ? `Edit — ${template.name}` : 'New Design Template'}</DialogTitle>
          <DialogDescription>{template ? 'Edit the draft. Publishing is explicit — vendors keep seeing the last published version until you publish again.' : 'Build a reusable design template from the settings registry.'}</DialogDescription>
        </DialogHeader>

        {template && (
          <div className="flex items-center gap-1 border-b">
            {['design', 'preview', 'versions'].map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-medium capitalize border-b-2 ${tab === t ? 'border-blue-600 text-blue-700' : 'border-transparent text-muted-foreground'}`}>{t}</button>
            ))}
          </div>
        )}
        {(!template || tab === 'design') && (
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 col-span-2">
                  <Label>Template type</Label>
                  <Select value={form.template_type} onValueChange={(v) => setForm({ ...form, template_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="theme">Theme — replaces a vendor's design when applied</SelectItem>
                      <SelectItem value="overlay">Overlay — seasonal layer (accent, primary, flourish, banner)</SelectItem>
                      <SelectItem value="preset">Preset — bundled full-theme snapshot (colour, type, shape & layout)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 col-span-2"><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div className="space-y-1 col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} /></div>
                <div className="space-y-1">
                  <Label>Category</Label>
                  <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Market</Label>
                  <Select value={form.market} onValueChange={(v) => setForm({ ...form, market: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{MARKETS.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Plan requirement (optional)</Label>
                  <Select value={form.plan_requirement || 'none'} onValueChange={(v) => setForm({ ...form, plan_requirement: v === 'none' ? '' : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No restriction</SelectItem>
                      {PLANS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1"><Label>Sort order</Label><Input type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} /></div>
                <div className="space-y-1 col-span-2"><Label>Cuisine tags (comma-separated)</Label><Input value={(form.cuisine_tags || []).join(', ')} onChange={(e) => setForm({ ...form, cuisine_tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} placeholder="italian, pizza" /></div>
              </div>
              <div className="border rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between"><Label>Seasonal window</Label><Switch checked={!!form.seasonal_window?.enabled} onCheckedChange={(v) => setForm({ ...form, seasonal_window: { ...form.seasonal_window, enabled: v } })} /></div>
                {form.seasonal_window?.enabled && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1"><Label className="text-xs">Start (MM-DD)</Label><Input value={form.seasonal_window.start || ''} onChange={(e) => setForm({ ...form, seasonal_window: { ...form.seasonal_window, start: e.target.value } })} placeholder="03-01" /></div>
                    <div className="space-y-1"><Label className="text-xs">End (MM-DD)</Label><Input value={form.seasonal_window.end || ''} onChange={(e) => setForm({ ...form, seasonal_window: { ...form.seasonal_window, end: e.target.value } })} placeholder="04-10" /></div>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">Auto-appears and auto-hides in each vendor's timezone. end ≤ start wraps the year boundary.</p>
              </div>
              {form.template_type === 'overlay' ? (
                <OverlayEditorForm config={config} setConfig={setConfig} />
              ) : (
                <>
                  <Button variant="outline" size="sm" onClick={() => setCaptureOpen(true)}><Camera className="w-4 h-4 mr-1" />Capture from a vendor</Button>
                  {tmWarns.length > 0 && (
                    <div className="space-y-1">{tmWarns.map((w, i) => <div key={i} className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1.5"><AlertTriangle className="w-3.5 h-3.5 mt-0.5" />{w}</div>)}</div>
                  )}
                  <TemplateEditorForm config={config} setConfig={setConfig} />
                </>
              )}
            </div>
            <div className="lg:sticky lg:top-2 self-start"><TemplatePreview config={config} /></div>
          </div>
        )}
        {tab === 'preview' && <TemplatePreview config={config} />}
        {tab === 'versions' && (
          <div className="space-y-2">
            {versions.length === 0 && <p className="text-sm text-muted-foreground">No saved versions yet.</p>}
            {versions.slice().reverse().map((v) => (
              <div key={v.version} className="flex items-center justify-between border rounded-lg px-3 py-2">
                <div>
                  <p className="text-sm font-medium">Version {v.version} {v.published && <Badge className="ml-2 bg-emerald-600 text-[10px]">PUBLISHED</Badge>}</p>
                  <p className="text-xs text-muted-foreground">{v.saved_by_name} · {new Date(v.saved_at).toLocaleString()} · {v.note}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => restoreVersion(v)}><RotateCcw className="w-4 h-4 mr-1" />Restore to draft</Button>
              </div>
            ))}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" onClick={() => save(false)} disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</Button>
          <Button onClick={() => save(true)} disabled={saving} className="bg-emerald-600 hover:bg-emerald-700">Save & publish</Button>
        </DialogFooter>
        <CaptureVendorDialog open={captureOpen} onClose={() => setCaptureOpen(false)} onCaptured={(c) => { setConfig(c.config); if (c.preview_colors?.length) setPreviewColors(c.preview_colors); if (!form.name && c.vendor_name) setForm((f) => ({ ...f, name: `${c.vendor_name} style` })); }} />
      </DialogContent>
    </Dialog>
  );
}