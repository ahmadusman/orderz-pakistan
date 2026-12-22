import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Plus, RotateCw, RotateCcw, Copy, Trash2, Minus,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DEFAULT_ZONE, MIN_SEATS, MAX_SEATS, TABLE_SHAPES,
} from '@/components/tables/floorPlanConfig';

// Editor panel for one selected table: number, shape, seats, zone, angle.
// Layout fields only — status, QR and order association are never edited here.
export default function FloorPlanTablePanel({ table, zones, onPatch, onDuplicate, onDelete }) {
  return (
    <>
      <p className="font-semibold text-sm">Table {table.table_number}</p>
      <div className="space-y-1">
        <Label htmlFor="fp-number" className="text-xs">Number</Label>
        <Input
          id="fp-number"
          value={table.table_number}
          onChange={(e) => onPatch({ table_number: e.target.value })}
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Shape</Label>
        <Select value={table.shape} onValueChange={(v) => onPatch({ shape: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {TABLE_SHAPES.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Seats (table size)</Label>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" className="h-8 w-8"
            onClick={() => onPatch({ capacity: Math.max(MIN_SEATS, (table.capacity || MIN_SEATS) - 1) })}>
            <Minus className="w-4 h-4" />
          </Button>
          <span className="flex-1 text-center font-semibold">{table.capacity || MIN_SEATS}</span>
          <Button variant="outline" size="icon" className="h-8 w-8"
            onClick={() => onPatch({ capacity: Math.min(MAX_SEATS, (table.capacity || MIN_SEATS) + 1) })}>
            <Plus className="w-4 h-4" />
          </Button>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="fp-zone" className="text-xs">Zone</Label>
        <Input
          id="fp-zone"
          value={table.location}
          onChange={(e) => onPatch({ location: e.target.value })}
          placeholder={DEFAULT_ZONE}
          list="fp-zones"
        />
        <datalist id="fp-zones">
          {zones.map((z) => <option key={z} value={z} />)}
        </datalist>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => onPatch({ rotation: ((table.rotation || 0) + 315) % 360 })}>
          <RotateCcw className="w-4 h-4 mr-1" />
          -45°
        </Button>
        <Button variant="outline" size="sm" onClick={() => onPatch({ rotation: ((table.rotation || 0) + 45) % 360 })}>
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