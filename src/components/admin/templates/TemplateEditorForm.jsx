import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DESIGN_SETTINGS } from '@/lib/designSettingsRegistry';
import { validateTemplateConfig } from '@/lib/designTemplateValidation';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

function Control({ field, value, onChange }) {
  if (field.type === 'toggle') {
    return <Switch checked={!!value} onCheckedChange={(v) => onChange(v)} />;
  }
  if (field.type === 'colour') {
    const safe = /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#FFFFFF';
    return (
      <div className="flex items-center gap-2">
        <input type="color" value={safe} onChange={(e) => onChange(e.target.value)} className="w-10 h-9 rounded border cursor-pointer" />
        <Input value={value || ''} onChange={(e) => onChange(e.target.value)} className="w-28 font-mono text-sm" placeholder="#FFFFFF" />
      </div>
    );
  }
  if (field.type === 'number') {
    return <Input type="number" value={value ?? ''} min={field.min} max={field.max} step={field.step} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} className="w-full" />;
  }
  if (field.type === 'select') {
    return (
      <Select value={String(value ?? '')} onValueChange={(v) => onChange(v)}>
        <SelectTrigger className="w-full"><SelectValue placeholder="Select…" /></SelectTrigger>
        <SelectContent>
          {field.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  }
  if (field.type === 'image') {
    return <Input value={value || ''} onChange={(e) => onChange(e.target.value)} className="w-full" placeholder="https://…" />;
  }
  if (field.type === 'object') {
    return <p className="text-xs text-muted-foreground italic">Carried from capture; edited in the live Design Studio.</p>;
  }
  return <Input value={value || ''} onChange={(e) => onChange(e.target.value)} className="w-full" />;
}

export default function TemplateEditorForm({ config, setConfig }) {
  const { errors, warnings } = validateTemplateConfig(config);
  const set = (id, v) => setConfig((c) => {
    const next = { ...c };
    if (v == null || v === '') delete next[id]; else next[id] = v;
    return next;
  });

  return (
    <div className="space-y-6">
      {(errors.length > 0 || warnings.length > 0) > 0 && (
        <div className="space-y-1">
          {errors.map((e, i) => (
            <div key={`e${i}`} className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2"><AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" /><span>{e.message}</span></div>
          ))}
          {warnings.map((w, i) => (
            <div key={`w${i}`} className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2"><AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" /><span>{w.message}</span></div>
          ))}
        </div>
      )}
      {errors.length === 0 && warnings.length === 0 && (
        <div className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="w-4 h-4" />All settings valid.</div>
      )}
      {DESIGN_SETTINGS.map((group) => (
        <details key={group.section} open className="border rounded-lg">
          <summary className="cursor-pointer px-4 py-3 font-semibold text-sm bg-muted/40 rounded-t-lg select-none">{group.label} <span className="text-xs text-muted-foreground font-normal">({group.fields.length})</span></summary>
          <div className="p-4 grid sm:grid-cols-2 gap-x-4 gap-y-4">
            {group.fields.filter((f) => f.type !== 'object' && f.type !== 'blocks').map((f) => (
              <div key={f.id} className="space-y-1">
                <Label className="text-xs flex items-center gap-1.5">
                  {f.label}
                  <span className="text-[10px] uppercase text-muted-foreground">{f.surface}</span>
                </Label>
                <Control field={f} value={config?.[f.id]} onChange={(v) => set(f.id, v)} />
              </div>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}