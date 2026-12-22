import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Pencil, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import FloorPlanTableNode from '@/components/tables/FloorPlanTableNode';
import FloorPlanElementNode from '@/components/tables/FloorPlanElementNode';
import FloorPlanTableDialog from '@/components/tables/FloorPlanTableDialog';
import {
  activeOrderByTable, planZones, zoneOf, reservationForTable,
  STATUS_FILL, OVERTIME_FILL,
} from '@/components/tables/floorPlanConfig';

const ALL_ZONES = 'all';

// Legend names the states in the vendor's words, not internal status keys.
// The swatches mirror exactly what a table looks like on the plan — including
// the dashed reserved border and the striped cleaning fill.
const LEGEND_ITEMS = [
  STATUS_FILL.available,
  STATUS_FILL.occupied,
  STATUS_FILL.needs_bill,
  OVERTIME_FILL,
  STATUS_FILL.reserved,
  STATUS_FILL.cleaning,
];

// Service view — tables at their real positions, grouped by zone. Live status
// arrives through the parent's full-rate poll + realtime subscription (the
// same money-critical exception pattern as Kitchen Display / Live Orders;
// see useVisibilityPoll).
export default function FloorPlanView({
  user,
  tables,
  orders,
  reservations = [],
  currency = 'PKR',
  onOpenQR,
  onEditPlan,
  standalone = false,
  fillHeight = false,
}) {
  const [zone, setZone] = useState(ALL_ZONES);
  const [dialogTable, setDialogTable] = useState(null);
  const [now, setNow] = useState(Date.now());

  // Elapsed-time ticker so seated durations advance without a refetch.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Vendor brand colour — fills seated tables so the plan carries the
  // restaurant's identity. The derived red "over time" state overrides it.
  const { data: profiles = [] } = useQuery({
    queryKey: ['floor-plan-profile', user?.id],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: user.id }, undefined, 1),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
  const brandColor = profiles[0]?.design_config?.primary_color || null;

  // Structural fixtures (counter, kitchen, doors, restrooms, halls, area
  // boundaries) — drawn beneath the tables so staff read the room itself.
  const { data: elements = [] } = useQuery({
    queryKey: ['floor-elements', user?.id],
    queryFn: () => base44.entities.FloorPlanElement.filter({ vendor_id: user.id }, 'created_date', 300),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  const zones = useMemo(() => planZones(tables), [tables]);
  const orderByTable = useMemo(() => activeOrderByTable(orders), [orders]);
  const reservationByTable = useMemo(() => {
    const map = {};
    for (const t of tables) {
      const r = reservationForTable(t, reservations, now);
      if (r) map[t.id] = r;
    }
    return map;
  }, [tables, reservations, now]);
  const visible = useMemo(
    () => (zone === ALL_ZONES ? tables : tables.filter((t) => zoneOf(t) === zone)),
    [tables, zone]
  );
  // A fixture with no zone belongs to the whole room and shows in every zone.
  const visibleElements = useMemo(
    () => (elements || []).filter(
      (el) => el.is_active !== false && (zone === ALL_ZONES || !el.zone || el.zone === zone)
    ),
    [elements, zone]
  );

  return (
    <div className={fillHeight ? 'flex flex-col flex-1 min-h-0 gap-3' : 'space-y-3'}>
      {/* Zone selector + plan tools */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5 flex-wrap">
          <button
            onClick={() => setZone(ALL_ZONES)}
            className={cn(
              'px-3 py-1.5 rounded-full text-sm font-medium border transition',
              zone === ALL_ZONES
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
            )}
          >
            All Zones
          </button>
          {zones.map((z) => (
            <button
              key={z}
              onClick={() => setZone(z)}
              className={cn(
                'px-3 py-1.5 rounded-full text-sm font-medium border transition',
                zone === z
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
              )}
            >
              {z}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {onEditPlan && (
            <Button variant="outline" size="sm" onClick={onEditPlan}>
              <Pencil className="w-4 h-4 mr-2" />
              Edit Plan
            </Button>
          )}
        </div>
      </div>

      {/* Plan canvas — 16:10 so percentage positions keep shapes true */}
      <div className={`relative w-full rounded-xl border border-slate-200 bg-slate-50 overflow-hidden ${fillHeight ? 'flex-1 min-h-0' : 'aspect-[16/10]'}`}>
        {/* Room fixtures first — never tappable, so they can't block a table. */}
        {visibleElements.map((el) => (
          <FloorPlanElementNode key={el.id} element={el} />
        ))}
        {visible.length === 0 && visibleElements.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <Users className="w-12 h-12 text-slate-300 mb-3" />
            <p className="font-semibold text-slate-600">
              {tables.length === 0 ? 'No tables yet' : `No tables in ${zone}`}
            </p>
            <p className="text-sm text-slate-400 mt-1">
              {tables.length === 0
                ? 'Add tables in the grid view, then lay them out with Edit Plan.'
                : 'Pick another zone or place tables in this zone with Edit Plan.'}
            </p>
          </div>
        ) : (
          visible.map((table) => (
            <FloorPlanTableNode
              key={table.id}
              table={table}
              order={orderByTable[table.id]}
              reservation={reservationByTable[table.id]}
              brandColor={brandColor}
              now={now}
              onTap={() => setDialogTable(table)}
            />
          ))
        )}
      </div>

      {/* Legend — vendor words; the seated swatch uses the brand colour */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-500">
        {LEGEND_ITEMS.map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            <span
              className={cn('w-4 h-3 rounded-sm border', item.fill, item.ring)}
              style={
                item === STATUS_FILL.occupied && brandColor
                  ? { backgroundColor: brandColor, borderColor: brandColor }
                  : undefined
              }
            />
            <span>{item.label}</span>
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-3 rounded-sm border-2 border-dashed border-sky-600" />
          <span>Booked — time badge shows the reservation</span>
        </span>
      </div>

      {dialogTable && (
        <FloorPlanTableDialog
          table={dialogTable}
          order={orderByTable[dialogTable.id]}
          reservation={reservationByTable[dialogTable.id]}
          user={user}
          currency={currency}
          onClose={() => setDialogTable(null)}
          onOpenQR={onOpenQR}
          standalone={standalone}
        />
      )}
    </div>
  );
}