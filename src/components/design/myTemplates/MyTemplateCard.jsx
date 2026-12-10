import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, CalendarClock, Pencil, Copy, Trash2, Loader2 } from 'lucide-react';

export default function MyTemplateCard({ template, busy, onApply, onSchedule, onRename, onDuplicate, onDelete, readOnly = false }) {
  const colors = Array.isArray(template.preview_colors) ? template.preview_colors.slice(0, 3) : [];

  return (
    <div className="border rounded-lg p-4">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h3 className="font-semibold truncate">{template.name}</h3>
          {template.description && <p className="text-sm text-gray-500 line-clamp-2">{template.description}</p>}
        </div>
        {template.is_current && <Badge className="bg-emerald-600 text-white shrink-0">Live</Badge>}
      </div>

      <div className="flex gap-2 mb-3">
        {colors.length === 0 && <div className="h-10 flex-1 rounded border border-dashed border-gray-300" />}
        {colors.map((color, i) => (
          <div key={i} className="h-10 flex-1 rounded border border-gray-200" style={{ backgroundColor: color }} />
        ))}
      </div>

      {readOnly ? (
        <p className="text-xs text-muted-foreground">Managed by your main branch</p>
      ) : (
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="flex-1" onClick={onApply} disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Check className="w-4 h-4 mr-1" />}
          Apply
        </Button>
        <Button size="sm" variant="outline" onClick={onSchedule} disabled={busy} title="Schedule"><CalendarClock className="w-4 h-4" /></Button>
        <Button size="sm" variant="outline" onClick={onRename} disabled={busy} title="Rename"><Pencil className="w-4 h-4" /></Button>
        <Button size="sm" variant="outline" onClick={onDuplicate} disabled={busy} title="Duplicate"><Copy className="w-4 h-4" /></Button>
        <Button size="sm" variant="outline" onClick={onDelete} disabled={busy} title="Delete"><Trash2 className="w-4 h-4" /></Button>
      </div>
      )}
    </div>
  );
}