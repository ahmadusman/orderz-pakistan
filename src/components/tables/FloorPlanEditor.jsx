import React, { useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQueryClient } from '@tanstack/react-query';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Undo2, Plus, RotateCw, RotateCcw, Copy, Trash2, Save, X, Minus, Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import FloorPlanTableNode from '@/components/tables/FloorPlanTableNode';
import {
  DEFAULT_ZONE, MIN_SEATS, MAX_SEATS, SNAP_PCT, TABLE_SHAPES, planZones, snap,
} from '@/components/tables/floorPlanConfig';

// Draft layout for one table. Existing tables carry their id; new ones get a
// tempId. Deletes are flagged, not removed, so Undo can bring them back.
function toDraft(table, index) {
  const positioned = Number.isFinite(table.x) && Number.isFinite(table.y);
  const spawn = {
    x: positioned ? table.x : 10 + (index % 5) * 17.5,
    y: positioned ? table.y : 15 + Math.floor(index / 5) * 25,
  };
  return {
    key: table.id,
    id: table.id,
    isNew: false,
    isDeleted: false,
    table_number: table.table_number,
    capacity: table.capacity || 4,
    location: (table.location || '').trim(),
    shape: table.shape || 'square',
    rotation: table.rotation || 0,
    x: snap(spawn.x),
    y: snap(spawn.y),
  };
}

// Floor plan editor — a separate edit mode, never the service view. Nothing is
// written to the database until Save, and Save only writes layout fields
// (x, y, shape, rotation — plus identity fields for newly added tables). Live
// status, QR codes and order association are never touched here.
export default function FloorPlanEditor({ user, tables, onCancel, onSaved }) {
  const initial = useMemo(() => (tables || []).map(toDraft), [tables]);
  const [draft, setDraft] = useState(initial);
  const [selectedKey, setSelectedKey] = useState(null);
  const [saving, setSaving] = useState(false);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const undoStack = useRef([]);
  const canvasRef = useRef(null);
  const queryClient = useQueryClient();

  const zones = useMemo(() => {
    const fromExisting = planZones(tables || []);
    const fromDraft = draft.filter((d) => !d.isDeleted && d.location).map((d) => d.location);
    return [...new Set([...fromExisting, ...fromDraft])];
  }, [tables, draft]);

  const selected = draft.find((d) => d.key === selectedKey && !d.isDeleted) || null;

  const pushUndo = () => {
    undoStack.current.push(JSON.stringify(draftRef.current));
    if (undoStack.current.length > 50) undoStack.current.shift();
  };

  const mutate = (fn) => {
    pushUndo();
    setDraft(fn(draftRef.current));
  };

  const patchSelected = (patch) => {
    mutate((list) => list.map((d) => (d.key === selectedKey ? { ...d, ...patch } : d)));
  };

  const handleUndo = () => {
    const last = undoStack.current.pop();
    if (!last) return;
    setDraft(JSON.parse(last));
  };

  // --- Drag with snap-to-grid (2.5% steps) ---
  const beginDrag = (event, key) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedKey(key);
    pushUndo();

    const move = (ev) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = snap(((ev.clientX - rect.left) / rect.width) * 100);
      const y = snap(((ev.clientY - rect.top) / rect.height) * 100);
      setDraft((list) => list.map((d) => (d.key === key ? { ...d, x, y } : d)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const handleAdd = () => {
    mutate((list) => {
      const live = list.filter((d) => !d.isDeleted);
      const nums = live
        .map((d) => parseInt(d.table_number, 10))
        .filter((n) => Number.isFinite(n));
      const next = (nums.length ? Math.max(...nums) : 0) + 1;
      const taken = new Set(live.map((d) => `${d.x},${d.y}`));
      let x = 50;
      let y = 50;
      let i = 0;
      while (taken.has(`${x},${y}`) && i < 40) {
        x = 10 + (i % 5) * 17.5;
        y = 15 + Math.floor(i / 5) * 25;
        i += 1;
      }
      const key = `new_${Date.now()}`;
      setSelectedKey(key);
      return [...list, {
        key,
        id: null,
        isNew: true,
        isDeleted: false,
        table_number: String(next),
        capacity: 4,
        location: zones[0] || DEFAULT_ZONE,
        shape: 'square',
        rotation: 0,
        x: snap(x),
        y: snap(y),
      }];
    });
  };

  const handleDuplicate = () => {
    if (!selected) return;
    mutate((list) => {
      const nums = list
        .filter((d) => !d.isDeleted)
        .map((d) => parseInt(d.table_number, 10))
        .filter((n) => Number.isFinite(n));
      const next = (nums.length ? Math.max(...nums) : 0) + 1;
      const key = `new_${Date.now()}`;
      setSelectedKey(key);
      return [...list, {
        ...selected,
        key,
        id: null,
        isNew: true,
        table_number: String(next),
        x: snap(selected.x + 3 * SNAP_PCT),
        y: snap(selected.y + 3 * SNAP_PCT),
      }];
    });
  };

  const handleDelete = () => {
    if (!selected) return;
    const key = selected.key;
    setSelectedKey(null);
    mutate((list) => list.map((d) => (d.key === key ? { ...d, isDeleted: true } : d)));
  };

  const handleCancel = async () => {
    if (undoStack.current.length > 0) {
      const discard = await confirmDialog({
        title: 'Discard changes?',
        body: 'Your edits to the floor plan have not been saved yet.',
        tone: 'danger',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep Editing',
      });
      if (!discard) return;
    }
    onCancel();
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const d of draft) {
        if (d.isDeleted) {
          if (!d.isNew && d.id) await base44.entities.Table.delete(d.id);
          continue;
        }
        const layout = {
          x: d.x,
          y: d.y,
          shape: d.shape,
          rotation: d.rotation || 0,
        };
        if (d.isNew) {
          await base44.entities.Table.create({
            vendor_id: user.id,
            table_number: d.table_number || 'T',
            capacity: d.capacity || 4,
            location: d.location || '',
            status: 'available',
            is_active: true,
            ...layout,
          });
        } else {
          // Layout fields only — status, QR and order association untouched.
          await base44.entities.Table.update(d.id, layout);
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['tables'] });
      await queryClient.invalidateQueries({ queryKey: ['floor-tables'] });
      toast.success('Floor plan saved');
      onSaved();
    } catch (e) {
      toast.error('Could not save the floor plan');
    }
    setSaving(false);
  };

  const live = draft.filter((d) => !d.isDeleted);

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={handleUndo} disabled={undoStack.current.length === 0}>
            <Undo2 className="w-4 h-4 mr-1" />
            Undo
          </Button>
          <Button size="sm" onClick={handleAdd}>
            <Plus className="w-4 h-4 mr-1" />
            Add Table
          </Button>
          <span className="text-xs text-slate-400 hidden sm:inline">
            Drag to move · snaps to a light grid · nothing saves until you press Save
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCancel} disabled={saving}>
            <X className="w-4 h-4 mr-1" />
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Save className="w-4 h-4 mr-1" />}
            Save Plan
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_260px] gap-3">
        {/* Canvas */}
        <div
          ref={canvasRef}
          className="relative w-full aspect-[16/10] rounded-xl border border-slate-200 bg-white overflow-hidden touch-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, #f1f5f9 1px, transparent 1px), linear-gradient(to bottom, #f1f5f9 1px, transparent 1px)',
            backgroundSize: `${SNAP_PCT}% ${SNAP_PCT}%`,
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setSelectedKey(null);
          }}
        >
          {live.map((d) => (
            <FloorPlanTableNode
              key={d.key}
              table={d}
              editable
              selected={d.key === selectedKey}
              onPointerDown={(e) => beginDrag(e, d.key)}
            />
          ))}
          {live.length === 0 && (
            <p className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm">
              No tables — use Add Table to place your first one.
            </p>
          )}
        </div>

        {/* Selection panel */}
        <div className="border rounded-lg p-3 space-y-3 self-start">
          {!selected ? (
            <p className="text-sm text-slate-400">
              Tap a table to edit its position, shape, seats and zone — or add a new one.
            </p>
          ) : (
            <>
              <p className="font-semibold text-sm">Table {selected.table_number}</p>
              <div className="space-y-1">
                <Label htmlFor="fp-number" className="text-xs">Number</Label>
                <Input
                  id="fp-number"
                  value={selected.table_number}
                  onChange={(e) => patchSelected({ table_number: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Shape</Label>
                <Select value={selected.shape} onValueChange={(v) => patchSelected({ shape: v })}>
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
                    onClick={() => patchSelected({ capacity: Math.max(MIN_SEATS, (selected.capacity || MIN_SEATS) - 1) })}>
                    <Minus className="w-4 h-4" />
                  </Button>
                  <span className="flex-1 text-center font-semibold">{selected.capacity || MIN_SEATS}</span>
                  <Button variant="outline" size="icon" className="h-8 w-8"
                    onClick={() => patchSelected({ capacity: Math.min(MAX_SEATS, (selected.capacity || MIN_SEATS) + 1) })}>
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="fp-zone" className="text-xs">Zone</Label>
                <Input
                  id="fp-zone"
                  value={selected.location}
                  onChange={(e) => patchSelected({ location: e.target.value })}
                  placeholder={DEFAULT_ZONE}
                  list="fp-zones"
                />
                <datalist id="fp-zones">
                  {zones.map((z) => <option key={z} value={z} />)}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={() => patchSelected({ rotation: ((selected.rotation || 0) + 315) % 360 })}>
                  <RotateCcw className="w-4 h-4 mr-1" />
                  -45°
                </Button>
                <Button variant="outline" size="sm" onClick={() => patchSelected({ rotation: ((selected.rotation || 0) + 45) % 360 })}>
                  <RotateCw className="w-4 h-4 mr-1" />
                  45°
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={handleDuplicate}>
                  <Copy className="w-4 h-4 mr-1" />
                  Duplicate
                </Button>
                <Button variant="outline" size="sm" className={cn('text-red-600 hover:bg-red-50')} onClick={handleDelete}>
                  <Trash2 className="w-4 h-4 mr-1" />
                  Delete
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}