import React, { useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Undo2, Plus, Save, X, Loader2 } from 'lucide-react';
import FloorPlanTableNode from '@/components/tables/FloorPlanTableNode';
import FloorPlanElementNode from '@/components/tables/FloorPlanElementNode';
import FloorPlanTablePanel from '@/components/tables/FloorPlanTablePanel';
import FloorPlanElementPanel from '@/components/tables/FloorPlanElementPanel';
import FloorPlanFixturesPalette from '@/components/tables/FloorPlanFixturesPalette';
import {
  DEFAULT_ZONE, SNAP_PCT, planZones, snap, tableBox,
  TABLE_MIN_W, TABLE_MIN_H,
} from '@/components/tables/floorPlanConfig';
import {
  ELEMENT_MIN_W, ELEMENT_MIN_H, fixtureKind,
} from '@/components/tables/floorPlanElements';

// Draft layout for one table. Existing tables carry their id; new ones get a
// tempId. Deletes are flagged, not removed, so Undo can bring them back.
function toDraft(table, index) {
  const positioned = Number.isFinite(table.x) && Number.isFinite(table.y);
  const spawn = {
    x: positioned ? table.x : 10 + (index % 5) * 17.5,
    y: positioned ? table.y : 15 + Math.floor(index / 5) * 25,
  };
  const box = tableBox(table);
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
    w: box.w,
    h: box.h,
  };
}

// Draft for one structural fixture (counter, kitchen, door, restroom, hall,
// area boundary). Same flag/undo shape as a table draft.
function toElementDraft(element) {
  const kind = fixtureKind(element.kind);
  return {
    key: element.id,
    id: element.id,
    isNew: false,
    isDeleted: false,
    kind: element.kind || 'other',
    label: element.label || '',
    zone: (element.zone || '').trim(),
    x: snap(Number.isFinite(element.x) ? element.x : 50),
    y: snap(Number.isFinite(element.y) ? element.y : 50),
    w: element.w || kind.w,
    h: element.h || kind.h,
    rotation: element.rotation || 0,
  };
}

// Floor plan editor — a separate edit mode, never the service view. Nothing is
// written to the database until Save, and Save only writes layout fields
// (x, y, shape/size, rotation — plus identity fields for newly added items).
// Live status, QR codes and order association are never touched here.
export default function FloorPlanEditor({ user, tables, onCancel, onSaved }) {
  const initial = useMemo(() => (tables || []).map(toDraft), [tables]);
  const [draft, setDraft] = useState(initial);
  const [elements, setElements] = useState([]);
  const [selectedKey, setSelectedKey] = useState(null);
  const [selectedElementKey, setSelectedElementKey] = useState(null);
  const [saving, setSaving] = useState(false);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const elementsRef = useRef(elements);
  elementsRef.current = elements;
  const undoStack = useRef([]);
  const elementsLoaded = useRef(false);
  const canvasRef = useRef(null);
  const queryClient = useQueryClient();

  // Fixtures already saved for this vendor. They load once into the draft so
  // every later edit (and Undo) works on the same list.
  const { data: savedElements, isSuccess: elementsFetched } = useQuery({
    queryKey: ['floor-elements', user?.id],
    queryFn: () => base44.entities.FloorPlanElement.filter({ vendor_id: user.id }, 'created_date', 300),
    enabled: !!user?.id,
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (!elementsFetched || elementsLoaded.current) return;
    elementsLoaded.current = true;
    setElements((savedElements || []).map(toElementDraft));
  }, [elementsFetched, savedElements]);

  const zones = useMemo(() => {
    const fromExisting = planZones(tables || []);
    const fromDraft = draft.filter((d) => !d.isDeleted && d.location).map((d) => d.location);
    const fromElements = elements.filter((d) => !d.isDeleted && d.zone).map((d) => d.zone);
    return [...new Set([...fromExisting, ...fromDraft, ...fromElements])];
  }, [tables, draft, elements]);

  const selected = draft.find((d) => d.key === selectedKey && !d.isDeleted) || null;
  const selectedElement = elements.find((d) => d.key === selectedElementKey && !d.isDeleted) || null;

  const pushUndo = () => {
    undoStack.current.push(JSON.stringify({ draft: draftRef.current, elements: elementsRef.current }));
    if (undoStack.current.length > 50) undoStack.current.shift();
  };

  const mutate = (fn) => {
    pushUndo();
    setDraft(fn(draftRef.current));
  };

  const mutateElements = (fn) => {
    pushUndo();
    setElements(fn(elementsRef.current));
  };

  const patchSelected = (patch) => {
    mutate((list) => list.map((d) => (d.key === selectedKey ? { ...d, ...patch } : d)));
  };

  const patchSelectedElement = (patch) => {
    mutateElements((list) => list.map((d) => (d.key === selectedElementKey ? { ...d, ...patch } : d)));
  };

  const handleUndo = () => {
    const last = undoStack.current.pop();
    if (!last) return;
    const parsed = JSON.parse(last);
    setDraft(parsed.draft);
    setElements(parsed.elements || []);
  };

  // --- Drag with snap-to-grid (2.5% steps) ---
  const trackPointer = (onMove) => {
    const move = (ev) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      onMove(
        snap(((ev.clientX - rect.left) / rect.width) * 100),
        snap(((ev.clientY - rect.top) / rect.height) * 100),
        rect
      );
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const beginDrag = (event, key) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedKey(key);
    setSelectedElementKey(null);
    pushUndo();
    trackPointer((x, y) => {
      setDraft((list) => list.map((d) => (d.key === key ? { ...d, x, y } : d)));
    });
  };

  const beginDragElement = (event, key) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedElementKey(key);
    setSelectedKey(null);
    pushUndo();
    trackPointer((x, y) => {
      setElements((list) => list.map((d) => (d.key === key ? { ...d, x, y } : d)));
    });
  };

  // Corner handle: the table grows symmetrically around its centre, so it
  // never jumps while the pointer is held.
  const beginResizeTable = (event, key) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedKey(key);
    setSelectedElementKey(null);
    pushUndo();
    trackPointer((px, py) => {
      setDraft((list) => list.map((d) => {
        if (d.key !== key) return d;
        return {
          ...d,
          w: Math.max(TABLE_MIN_W, snap(Math.abs(px - d.x) * 2)),
          h: Math.max(TABLE_MIN_H, snap(Math.abs(py - d.y) * 2)),
        };
      }));
    });
  };

  // Corner handle: the fixture grows symmetrically around its centre, so it
  // never jumps while the pointer is held.
  const beginResizeElement = (event, key) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedElementKey(key);
    setSelectedKey(null);
    pushUndo();
    trackPointer((px, py) => {
      setElements((list) => list.map((d) => {
        if (d.key !== key) return d;
        return {
          ...d,
          w: Math.max(ELEMENT_MIN_W, snap(Math.abs(px - d.x) * 2)),
          h: Math.max(ELEMENT_MIN_H, snap(Math.abs(py - d.y) * 2)),
        };
      }));
    });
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
      setSelectedElementKey(null);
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
        w: tableBox({ shape: 'square' }).w,
        h: tableBox({ shape: 'square' }).h,
      }];
    });
  };

  const handleAddElement = (kindId) => {
    const kind = fixtureKind(kindId);
    const key = `elem_${Date.now()}`;
    mutateElements((list) => [...list, {
      key,
      id: null,
      isNew: true,
      isDeleted: false,
      kind: kindId,
      label: kind.label,
      zone: '',
      x: 50,
      y: 50,
      w: kind.w,
      h: kind.h,
      rotation: 0,
    }]);
    setSelectedElementKey(key);
    setSelectedKey(null);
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

  const handleDuplicateElement = () => {
    if (!selectedElement) return;
    const key = `elem_${Date.now()}`;
    mutateElements((list) => [...list, {
      ...selectedElement,
      key,
      id: null,
      isNew: true,
      x: snap(selectedElement.x + 3 * SNAP_PCT),
      y: snap(selectedElement.y + 3 * SNAP_PCT),
    }]);
    setSelectedElementKey(key);
  };

  const handleDelete = () => {
    if (!selected) return;
    const key = selected.key;
    setSelectedKey(null);
    mutate((list) => list.map((d) => (d.key === key ? { ...d, isDeleted: true } : d)));
  };

  const handleDeleteElement = () => {
    if (!selectedElement) return;
    const key = selectedElement.key;
    setSelectedElementKey(null);
    mutateElements((list) => list.map((d) => (d.key === key ? { ...d, isDeleted: true } : d)));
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
          w: d.w,
          h: d.h,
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

      for (const el of elements) {
        if (el.isDeleted) {
          if (!el.isNew && el.id) await base44.entities.FloorPlanElement.delete(el.id);
          continue;
        }
        const shape = {
          kind: el.kind,
          label: el.label || '',
          zone: el.zone || '',
          x: el.x,
          y: el.y,
          w: el.w,
          h: el.h,
          rotation: el.rotation || 0,
        };
        if (el.isNew) {
          await base44.entities.FloorPlanElement.create({
            vendor_id: user.id,
            is_active: true,
            ...shape,
          });
        } else {
          await base44.entities.FloorPlanElement.update(el.id, shape);
        }
      }

      await queryClient.invalidateQueries({ queryKey: ['tables'] });
      await queryClient.invalidateQueries({ queryKey: ['floor-tables'] });
      await queryClient.invalidateQueries({ queryKey: ['floor-elements'] });
      toast.success('Floor plan saved');
      onSaved();
    } catch (e) {
      toast.error('Could not save the floor plan');
    }
    setSaving(false);
  };

  const live = draft.filter((d) => !d.isDeleted);
  const liveElements = elements.filter((d) => !d.isDeleted);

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

      <FloorPlanFixturesPalette onAdd={handleAddElement} />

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
            if (e.target === e.currentTarget) {
              setSelectedKey(null);
              setSelectedElementKey(null);
            }
          }}
        >
          {/* Fixtures sit beneath tables — the room first, the seats on top. */}
          {liveElements.map((d) => (
            <FloorPlanElementNode
              key={d.key}
              element={d}
              editable
              selected={d.key === selectedElementKey}
              onPointerDown={(e) => beginDragElement(e, d.key)}
              onResizeStart={(e) => beginResizeElement(e, d.key)}
            />
          ))}
          {live.map((d) => (
            <FloorPlanTableNode
              key={d.key}
              table={d}
              editable
              selected={d.key === selectedKey}
              onPointerDown={(e) => beginDrag(e, d.key)}
              onResizeStart={(e) => beginResizeTable(e, d.key)}
            />
          ))}
          {live.length === 0 && liveElements.length === 0 && (
            <p className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm">
              Nothing on the plan yet — add a table or a fixture.
            </p>
          )}
        </div>

        {/* Selection panel */}
        <div className="border rounded-lg p-3 space-y-3 self-start">
          {selected ? (
            <FloorPlanTablePanel
              table={selected}
              zones={zones}
              onPatch={patchSelected}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
            />
          ) : selectedElement ? (
            <FloorPlanElementPanel
              element={selectedElement}
              zones={zones}
              onPatch={patchSelectedElement}
              onDuplicate={handleDuplicateElement}
              onDelete={handleDeleteElement}
            />
          ) : (
            <p className="text-sm text-slate-400">
              Tap a table to edit its position, shape, seats and zone — or add a fixture like the
              counter, kitchen, doors, restrooms or an area boundary.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}