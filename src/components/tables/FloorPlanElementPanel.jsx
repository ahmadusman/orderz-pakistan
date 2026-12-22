import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Minus, Plus, RotateCw, RotateCcw, Copy, Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEFAULT_ZONE, SNAP_PCT } from '@/components/tables/floorPlanConfig';
import {
  FIXTURE_KINDS, ELEMENT_MIN_W, ELEMENT_MIN_H, fixtureKind,
} from '@/components/tables/floorPlanElements';

// Editor panel for one selected fixture: what it is, what it says, how big it
// is and which zone it belongs to. Size steps match the canvas grid so the
// plan stays tidy.
export default function FloorPlanElementPanel({ element, zones, onPatch, onDuplicate, onDelete }) {
  const kind = fixtureKind(element.kind);
  const step = (value, delta, min) => Math.max(min, Math.round((value + delta) / SNAP_PCT) * SNAP_PCT);

  return (
    <>
      <p className="font-semibold text-sm">{element.label || kind.label}</p>
      <div className="space-y-1">
        <Label htmlFor="fp-el-label" className="text-xs">Label</Label>
        <Input
          id="fp-el-label"
          value={element.label || ''}
          onChange={(e) => onPatch({ label: e.target.value })}
          placeholder={kind.label}
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Type</Label>
        <Select value={element.kind} onValueChange={(v) => onPatch({ kind: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {FIXTURE_KINDS.map((k) => (
              <SelectItem key={k.id} value={k.id}>{k.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Size</Label>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8"
              onClick={() => onPatch({ w: step(element.w || kind.w, -2 * SNAP_PCT, ELEMENT_MIN_W) })}>
              <Minus className="w-3.5 h-3.5" />
            </Button>
            <span className="flex-1 text-center text-xs font-semibold">{Math.round(element.w || kind.w)}%</span>
            <Button variant="outline" size="icon" className="h-8 w-8"
              onClick={() => onPatch({ w: step(element.w || kind.w, 2 * SNAP_PCT, ELEMENT_MIN_W) })}>
              <Plus className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8"
              onClick={() => onPatch({ h: step(element.h || kind.h, -2 * SNAP_PCT, ELEMENT_MIN_H) })}>
              <Minus className="w-3.5 h-3.5" />
            </Button>
            <span className="flex-1 text-center text-xs font-semibold">{Math.round(element.h || kind.h)}%</span>
            <Button variant="outline" size="icon" className="h-8 w-8"
              onClick={() => onPatch({ h: step(element.h || kind.h, 2 * SNAP_PCT, ELEMENT_MIN_H) })}>
              <Plus className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
        <p className="text-[11px] text-slate-400">Or drag the blue corner handle on the plan.</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="fp-el-zone" className="text-xs">Zone (blank = all zones)</Label>
        <Input
          id="fp-el-zone"
          value={element.zone || ''}
          onChange={(e) => onPatch({ zone: e.target.value })}
          placeholder={DEFAULT_ZONE}
          list="fp-el-zones"
        />
        <datalist id="fp-el-zones">
          {zones.map((z) => <option key={z} value={z} />)}
        </datalist>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => onPatch({ rotation: ((element.rotation || 0) + 315) % 360 })}>
          <RotateCcw className="w-4 h-4 mr-1" />
          -45°
        </Button>
        <Button variant="outline" size="sm" onClick={() => onPatch({ rotation: ((element.rotation || 0) + 45) % 360 })}>
          <RotateCw className="w-4 h-4 mr-1" />
          45°
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={onDuplicate}>
          <Copy className="w-4 h-4 mr-1" />
          Duplicate
        </Button>
        <Button variant="outline" size="sm" className={cn('text-red-600 hover:bg-red-50')} onClick={onDelete}>
          <Trash2 className="w-4 h-4 mr-1" />
          Delete
        </Button>
      </div>
    </>
  );
}