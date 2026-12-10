import React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Crown, Loader2 } from 'lucide-react';
import { toast, confirmDialog } from '@/lib/dialogs';

// DESIGN CONTROL — admin-only, per restaurant group.
//
// One store is the group's design master: its design edits, template applies
// and schedules flow to every branch. The other stores are locked clones that
// receive the look but cannot change it. This panel only calls the
// manageRestaurantGroup function, which re-checks the admin role and the
// "at least one unlocked store" rule server-side — the screen is never the
// authority.
export default function GroupDesignControl({ group, busy, onSetMaster, onToggleLock }) {
  const members = group?.members || [];
  const unlockedCount = members.filter((m) => m.design_locked !== true).length;

  const makeMaster = async (member) => {
    const name = member.store_name || member.vendor_id;
    const ok = await confirmDialog({
      title: 'Move design control?',
      body: `This will move design control to ${name} and lock all other branches. Continue?`,
      confirmLabel: 'Make master',
      cancelLabel: 'Cancel',
    });
    if (!ok) return;
    onSetMaster(member);
  };

  const toggleLock = (member, next) => {
    if (next && member.design_locked !== true && unlockedCount <= 1) {
      toast.error('A group needs at least one unlocked store. Make another store the design master first.');
      return;
    }
    onToggleLock(member, next);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <Crown className="w-3.5 h-3.5" /> Design control
      </div>
      <p className="text-xs text-slate-500">
        The master store edits, applies and schedules the design; every branch in the group receives it.
      </p>

      <div className="space-y-1.5">
        {members.map((member) => {
          const isMaster = String(member.design_role || 'master') === 'master';
          const isLocked = member.design_locked === true;
          return (
            <div
              key={member.vendor_id}
              className="flex items-center gap-2 rounded-md bg-white border border-slate-200 px-3 py-2 text-sm flex-wrap"
            >
              <span className="truncate">{member.store_name || member.vendor_id}</span>

              <Badge
                variant={isMaster ? 'default' : 'secondary'}
                className="text-[10px] shrink-0"
              >
                {isMaster ? 'Master' : 'Clone'}
              </Badge>
              <Badge variant="outline" className="text-[10px] shrink-0">
                {isLocked ? 'Locked' : 'Unlocked'}
              </Badge>

              <div className="ml-auto flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => makeMaster(member)}
                  disabled={!!busy || (isMaster && !isLocked)}
                >
                  {busy.includes(member.vendor_id) ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Crown className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Make master
                </Button>

                <label className="flex items-center gap-2 text-xs text-slate-500">
                  Locked
                  <Switch
                    checked={isLocked}
                    onCheckedChange={(next) => toggleLock(member, next)}
                    disabled={!!busy}
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}