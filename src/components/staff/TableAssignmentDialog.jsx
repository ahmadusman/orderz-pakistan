import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Users } from 'lucide-react';

// Manager-side table assignment — the source of truth for which tables a
// waiter covers. Tables are grouped by their zone (Table.location), so a whole
// section can be handed over in one tap, and saving is exclusive: a table
// coming to this waiter is removed from any other waiter first. Checks always
// stay on the table itself — assignment only filters the waiter's "My Tables"
// view, so a section handover never moves an order.
export default function TableAssignmentDialog({ staff, open, onOpenChange }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    if (open) setSelected(staff?.assigned_tables || []);
  }, [open, staff]);

  const { data: tables = [], isLoading } = useQuery({
    queryKey: ['tables', staff?.vendor_id],
    queryFn: () => base44.entities.Table.filter({ vendor_id: staff.vendor_id, is_active: true }),
    enabled: open && !!staff,
  });

  const { data: allStaff = [] } = useQuery({
    queryKey: ['staff'],
    queryFn: () => base44.entities.Staff.filter({ vendor_id: staff.vendor_id }),
    enabled: open && !!staff,
  });

  // Which other waiter (if any) currently covers each table.
  const holderByTableId = {};
  for (const other of allStaff) {
    if (other.id === staff?.id || !other.is_active) continue;
    for (const id of other.assigned_tables || []) {
      if (!(id in holderByTableId)) holderByTableId[id] = other.name;
    }
  }

  const zoneMap = new Map();
  for (const table of tables) {
    const zone = (table.location || '').trim() || 'Main Hall';
    if (!zoneMap.has(zone)) zoneMap.set(zone, []);
    zoneMap.get(zone).push(table);
  }
  const zones = [...zoneMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  const toggle = (id) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const toggleZone = (zoneTables) => {
    const ids = zoneTables.map((t) => t.id);
    const allSelected = ids.every((id) => selected.includes(id));
    setSelected((s) =>
      allSelected
        ? s.filter((id) => !ids.includes(id))
        : [...new Set([...s, ...ids])]
    );
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      // Exclusive assignment: pull the chosen tables off any other waiter.
      const affected = allStaff.filter(
        (s) => s.id !== staff.id && (s.assigned_tables || []).some((id) => selected.includes(id))
      );
      await Promise.all(
        affected.map((s) =>
          base44.entities.Staff.update(s.id, {
            assigned_tables: (s.assigned_tables || []).filter((id) => !selected.includes(id)),
          })
        )
      );
      return base44.entities.Staff.update(staff.id, { assigned_tables: selected });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      onOpenChange(false);
      toast.success('Table assignment saved');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to save assignment');
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            Tables — {staff?.name}
          </DialogTitle>
          <DialogDescription>
            Pick the tables this waiter covers. Tap a section name to hand over
            the whole section at once.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto" />
          </div>
        ) : tables.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <p className="text-sm">No active tables yet.</p>
            <p className="text-xs mt-1">Create tables first in Dining Table Management.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {zones.map(([zone, zoneTables]) => {
              const zoneIds = zoneTables.map((t) => t.id);
              const selectedCount = zoneIds.filter((id) => selected.includes(id)).length;
              const allSelected = selectedCount === zoneIds.length;
              return (
                <div key={zone} className="border rounded-lg">
                  <button
                    type="button"
                    onClick={() => toggleZone(zoneTables)}
                    className={`w-full flex items-center justify-between px-4 py-2 rounded-t-lg text-left ${
                      allSelected ? 'bg-blue-50' : 'bg-gray-50 hover:bg-gray-100'
                    }`}
                  >
                    <span className="font-semibold text-sm">
                      {zone}
                      <span className="text-xs font-normal text-gray-500 ml-2">
                        {selectedCount}/{zoneIds.length}
                      </span>
                    </span>
                    <Badge variant={allSelected ? 'default' : 'secondary'} className="text-xs">
                      {allSelected ? 'Whole section' : 'Select all'}
                    </Badge>
                  </button>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3">
                    {zoneTables.map((table) => {
                      const isSelected = selected.includes(table.id);
                      const holder = holderByTableId[table.id];
                      return (
                        <label
                          key={table.id}
                          className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-sm ${
                            isSelected ? 'border-blue-500 bg-blue-50' : 'hover:border-blue-300'
                          }`}
                        >
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggle(table.id)}
                          />
                          <span className="flex-1">
                            <span className="font-medium">T{table.table_number}</span>
                            {holder && (
                              <span className="block text-[11px] text-gray-500 truncate">
                                {holder}
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-gray-500">
                {selected.length} table{selected.length === 1 ? '' : 's'} selected
              </p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button
                  className="bg-blue-600 hover:bg-blue-700"
                  disabled={saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                >
                  {saveMutation.isPending ? 'Saving...' : 'Save Assignment'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}