import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import RiderFormDialog from '@/components/delivery/RiderFormDialog';
import { rosterViewModel, deactivateConfirm } from '@/lib/riderRoster';
import { confirmDialog } from '@/lib/dialogs';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { Bike, Plus, Edit2, Trash2, Phone, Wallet, Power, User, RotateCcw } from 'lucide-react';

const STATUS_CHIP = {
  available: 'bg-vd-accentSoft text-vd-accentText',
  on_delivery: 'bg-vd-warnChip text-vd-warnChipText',
  offline: 'bg-vd-muted text-vd-meta',
};

// The vendor-facing rider roster drawer. This is the vendor's roster ONLY —
// DeliveryRiderFlow (the rider's own screen on their own phone) is untouched.
// Cash figures are DERIVED (orders − settlements − write-offs, the same math
// Cash Management and Day End use) so they can never drift from Money.
//
// One-way-door rules (tests/riderRoster.test.js):
//   - ALL riders are listed, split into Active / Inactive sections.
//   - Every inactive rider has a Reactivate action.
//   - "Add rider" always renders, even with an empty roster.
//   - Deactivating confirms what it does; a rider with unsettled COD cash
//     stays visible in the Inactive section until the float is settled.
export default function RiderRosterDrawer({ open, onOpenChange, riders, orders, dispatches = [], movements, currency, vendorId, onChanged }) {
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);

  // Active deliveries are counted from the live in-house DISPATCH (the source
  // of truth for who has an order), not the order's rider mirror.
  const model = rosterViewModel(riders, orders, movements, dispatches);

  const openAdd = () => { setEditing(null); setShowForm(true); };
  const openEdit = (rider) => { setEditing(rider); setShowForm(true); };

  const toggleActive = async (card) => {
    const { rider, isInactive } = card;
    if (!isInactive) {
      const ok = await confirmDialog(deactivateConfirm(card, currency));
      if (!ok) return;
    }
    try {
      await base44.entities.DeliveryRider.update(rider.id, { is_active: isInactive });
      toast.success(isInactive ? `${rider.name} reactivated` : `${rider.name} deactivated`);
      onChanged?.();
    } catch (e) {
      toast.error(e?.message || 'Could not update rider');
    }
  };

  const removeRider = async (rider) => {
    if (await confirmDialog({ title: 'Delete rider?', body: `Delete ${rider.name}? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      try {
        await base44.entities.DeliveryRider.delete(rider.id);
        toast.success(`${rider.name} deleted`);
        onChanged?.();
      } catch (e) {
        toast.error(e?.message || 'Could not delete rider');
      }
    }
  };

  const renderCard = (card) => {
    const { rider, isInactive, float } = card;
    const status = rider.current_status || 'offline';
    return (
      <div key={rider.id} className={`rounded-vd-card border border-vd-divider p-3 ${isInactive ? 'opacity-70' : ''}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-vd-pill bg-vd-accentSoft">
              <User className="h-4 w-4 text-vd-accent" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-vd-text">{rider.name}</p>
              <div className="flex items-center gap-1.5">
                <Badge className={`${STATUS_CHIP[status] || STATUS_CHIP.offline} border-0 text-[11px]`}>
                  {status.replace(/_/g, ' ')}
                </Badge>
                {isInactive && (
                  <Badge variant="outline" className="border-0 bg-vd-muted text-[11px] text-vd-meta">Inactive</Badge>
                )}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button size="icon" variant="ghost" onClick={() => openEdit(rider)} aria-label="Edit rider"><Edit2 className="h-4 w-4" /></Button>
            {!isInactive ? (
              <Button size="icon" variant="ghost" onClick={() => toggleActive(card)} aria-label="Deactivate rider"><Power className="h-4 w-4 text-vd-meta" /></Button>
            ) : null}
            <Button size="icon" variant="ghost" onClick={() => removeRider(rider)} aria-label="Delete rider"><Trash2 className="h-4 w-4 text-vd-dangerChipText" /></Button>
          </div>
        </div>

        <div className="mt-2 flex items-center gap-1.5 text-xs text-vd-meta">
          <Phone className="h-3.5 w-3.5" />{rider.phone}
          {rider.vehicle_type && <span className="capitalize">· {rider.vehicle_type}</span>}
        </div>

        {/* Derived COD float — same math as Money → Cash */}
        <div className="mt-2 flex items-center justify-between gap-2 rounded-vd-control bg-vd-muted px-3 py-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-xs text-vd-meta"><Wallet className="h-3.5 w-3.5" />COD float outstanding</p>
            <p className="font-semibold text-vd-text tabular-nums">{currency} {float.outstanding.toFixed(2)}</p>
          </div>
          {float.outstanding > 0.01 && (
            <Link to="/Money?tab=cash" onClick={() => onOpenChange(false)} className="shrink-0 text-xs font-semibold text-vd-accent hover:underline">
              Settle in Money → Cash
            </Link>
          )}
        </div>

        {/* Reactivate — the way out of the Inactive section. Always visible on
            inactive riders; never gated on anything. */}
        {isInactive && (
          <Button size="sm" variant="outline" onClick={() => toggleActive(card)} className="mt-2 w-full rounded-vd-control">
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />Reactivate
          </Button>
        )}
      </div>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-md">
        <SheetHeader className="border-b border-vd-divider p-4">
          <SheetTitle className="flex items-center gap-2">
            <Bike className="h-5 w-5 text-vd-accent" />Riders
            <span className="rounded-vd-pill bg-vd-muted px-2 py-0.5 text-xs font-semibold text-vd-meta">{(riders || []).length}</span>
          </SheetTitle>
          <p className="text-xs text-vd-meta">Your delivery roster — add, edit, deactivate and track each rider's COD float.</p>
        </SheetHeader>

        <div className="space-y-3 p-4">
          <Button onClick={openAdd} className="w-full rounded-vd-control bg-emerald-600 text-white font-semibold shadow-sm hover:bg-emerald-700 border border-emerald-700">
            <Plus className="mr-1.5 h-4 w-4" />Add rider
          </Button>

          {(riders || []).length === 0 ? (
            <div className="rounded-vd-card border border-vd-divider p-6 text-center">
              <Bike className="mx-auto mb-2 h-10 w-10 opacity-20" />
              <p className="text-sm text-vd-meta">No riders yet — add your first one.</p>
            </div>
          ) : (
            <>
              {model.active.length === 0 && (
                <p className="rounded-vd-control bg-vd-warnChip px-3 py-2 text-xs text-vd-warnChipText">
                  No active riders — reactivate one below or add a new one.
                </p>
              )}
              {model.active.map(renderCard)}
              {model.inactive.length > 0 && (
                <div className="space-y-3 pt-1">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-vd-meta">
                    <Power className="h-3.5 w-3.5" />Inactive ({model.inactive.length})
                  </p>
                  {model.inactive.map(renderCard)}
                </div>
              )}
            </>
          )}
        </div>

        <RiderFormDialog
          open={showForm}
          onOpenChange={(o) => { setShowForm(o); if (!o) setEditing(null); }}
          rider={editing}
          vendorId={vendorId}
          onSaved={() => onChanged?.()}
        />
      </SheetContent>
    </Sheet>
  );
}