import React from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { validateOverlayConfig, FLOURISH_OPTIONS } from '@/lib/seasonalOverlay';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

// Focused editor for overlay templates. An overlay may only set accent, primary,
// a flourish and a banner line — so this replaces the full TemplateEditorForm
// when template_type === 'overlay'. Validation runs live against the same
// validateOverlayConfig the server uses on save.

export default function OverlayEditorForm({ config, setConfig }) {
  const { errors } = validateOverlayConfig(config);
  const set = (id, v) =>
    setConfig((c) => {
      const next = { ...c };
      if (v == null || v === '') delete next[id];
      else next[id] = v;
      return next;
    });

  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-800">
        An overlay only changes <strong>accent</strong>, <strong>primary</strong>, one <strong>flourish</strong> and an optional <strong>banner line</strong>. It never touches layout, fonts or radius, and is ignored outside its seasonal window — the vendor's base theme shows through automatically.
      </div>

      {errors.length > 0 && (
        <div className="space-y-1">
          {errors.map((e, i) => (
            <div key={i} className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" /><span>{e.message}</span>
            </div>
          ))}
        </div>
      )}
      {errors.length === 0 && (
        <div className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="w-4 h-4" />Overlay valid.</div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label>Primary colour</Label>
          <input type="color" value={config?.primary_color || '#FFFFFF'} onChange={(e) => set('primary_color', e.target.value)} className="w-full h-9 rounded border cursor-pointer" />
        </div>
        <div className="space-y-1">
          <Label>Accent colour</Label>
          <input type="color" value={config?.accent_color || '#FFFFFF'} onChange={(e) => set('accent_color', e.target.value)} className="w-full h-9 rounded border cursor-pointer" />
        </div>
      </div>

      <div className="space-y-1">
        <Label>Decorative flourish</Label>
        <Select value={String(config?.flourish || 'none')} onValueChange={(v) => set('flourish', v === 'none' ? null : v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {FLOURISH_OPTIONS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1">
        <Label>Banner line (optional)</Label>
        <Textarea value={config?.banner_line || ''} onChange={(e) => set('banner_line', e.target.value)} rows={2} placeholder="e.g. Ramadan Mubarak! Enjoy our special iftar menu." />
      </div>
    </div>
  );
}