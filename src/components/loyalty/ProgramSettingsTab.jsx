import React, { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Award, Calendar, Check, Edit2, Gift, Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import TierEditor from '@/components/loyalty/TierEditor';

// Long enough that a burst of typing is one save, short enough to feel immediate.
const SAVE_DELAY = 700;

const sortedTiers = (tiers) =>
  [...(Array.isArray(tiers) ? tiers : [])].sort(
    (a, b) => (Number(a?.min_points) || 0) - (Number(b?.min_points) || 0)
  );

// Every value the settings form edits, held as text while the vendor types —
// parsing per keystroke would swallow a trailing "." or a half-typed "100".
function draftFrom(program) {
  return {
    program_name: program?.program_name || '',
    points_per_currency: String(program?.points_per_currency ?? 1),
    minimum_order_amount: String(program?.minimum_order_amount ?? 0),
    points_expiry_days: String(program?.points_expiry_days ?? 365),
    welcome_bonus_points: String(program?.welcome_bonus_points ?? 0),
    birthday_bonus_points: String(program?.birthday_bonus_points ?? 0),
    referral_bonus_points: String(program?.referral_bonus_points ?? 0),
    is_active: !!program?.is_active,
    tier_system_enabled: !!program?.tier_system_enabled,
  };
}

const float = (v, fallback) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};
const integer = (v, fallback) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
};

function payloadFor(draft) {
  return {
    program_name: draft.program_name,
    points_per_currency: float(draft.points_per_currency, 1),
    minimum_order_amount: float(draft.minimum_order_amount, 0),
    points_expiry_days: integer(draft.points_expiry_days, 365),
    welcome_bonus_points: integer(draft.welcome_bonus_points, 0),
    birthday_bonus_points: integer(draft.birthday_bonus_points, 0),
    referral_bonus_points: integer(draft.referral_bonus_points, 0),
    is_active: draft.is_active,
    tier_system_enabled: draft.tier_system_enabled,
  };
}

/**
 * Program configuration.
 *
 * SAVES ARE DEBOUNCED: the old form called the update mutation (and fired a
 * toast) on every keystroke, so typing a program name wrote a dozen times and
 * stacked a dozen toasts. Here the draft settles for 700ms, then ONE save runs
 * and ONE toast (reused by id, so it replaces itself) reports it.
 */
export default function ProgramSettingsTab({ program, currency, onSave, readOnly = false }) {
  const [draft, setDraft] = useState(() => draftFrom(program));
  const [status, setStatus] = useState('idle'); // idle | saving | saved
  const [editingTiers, setEditingTiers] = useState(null);

  const saveRef = useRef(onSave);
  useEffect(() => { saveRef.current = onSave; }, [onSave]);
  const skipNextSave = useRef(true);

  // A different program record (vendor switch) re-seeds the form.
  useEffect(() => {
    if (!program?.id) return;
    skipNextSave.current = true;
    setDraft(draftFrom(program));
    setStatus('idle');
  }, [program?.id]);

  useEffect(() => {
    if (!program?.id) return;
    if (skipNextSave.current) { skipNextSave.current = false; return; }

    const timer = setTimeout(async () => {
      setStatus('saving');
      const result = await saveRef.current(payloadFor(draft));
      if (result?.error) {
        setStatus('idle');
        toast.error(result.error);
        return;
      }
      setStatus('saved');
      toast.success('Loyalty program updated', { id: 'loyalty-settings-saved' });
    }, SAVE_DELAY);

    return () => clearTimeout(timer);
  }, [draft, program?.id]);

  // A grouped member's screen is READ-ONLY: the form is disabled below, and this
  // guard means no draft change can trigger the debounced save either. The server
  // refuses the write for a non-primary regardless.
  const set = (patch) => {
    if (readOnly) return;
    setDraft((d) => ({ ...d, ...patch }));
  };

  // Saving the ladder re-tiers the membership in the same step: a stored tier is
  // only (balance + ladder) cached, so a new threshold has to be applied to every
  // wallet or the Customers list keeps showing the old rung.
  // The ladder is saved through the same server path as the rest of the program,
  // which writes it to the group scope and re-tiers the POOLED membership in one
  // step (a grouped primary cannot update the record from the browser).
  const saveTiersMutation = useMutation({
    mutationFn: async (tiers) => {
      const result = await saveRef.current({ tiers });
      if (result?.error) throw new Error(result.error);
      return result || {};
    },
    onSuccess: (data) => {
      setEditingTiers(null);
      const changed = Number(data?.retiered) || 0;
      toast.success(`Tiers saved — ${changed} member${changed === 1 ? '' : 's'} re-tiered`);
    },
    onError: (error) => toast.error('Failed to save tiers: ' + error.message),
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Loyalty Program Configuration</CardTitle>
            <CardDescription>Configure how your loyalty program works</CardDescription>
          </div>
          <span className="text-xs text-gray-500 h-5 flex items-center gap-1">
            {status === 'saving' && (<><Loader2 className="w-3 h-3 animate-spin" /> Saving…</>)}
            {status === 'saved' && (<><Check className="w-3 h-3 text-emerald-600" /> Saved</>)}
          </span>
        </div>
      </CardHeader>
      <CardContent className={readOnly ? 'space-y-6 pointer-events-none select-none opacity-70' : 'space-y-6'}>
        {/* Program Status */}
        <div className="flex items-center justify-between p-4 bg-purple-50 rounded-lg">
          <div>
            <Label className="text-lg font-semibold">Program Status</Label>
            <p className="text-sm text-gray-600 mt-1">
              {draft.is_active ? 'Customers can earn and redeem points' : 'Program is currently disabled'}
            </p>
          </div>
          <Switch checked={draft.is_active} onCheckedChange={(checked) => set({ is_active: checked })} />
        </div>

        {/* Basic Settings */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label>Program Name</Label>
            <Input
              value={draft.program_name}
              onChange={(e) => set({ program_name: e.target.value })}
              placeholder="Loyalty Rewards"
            />
          </div>

          <div className="space-y-2">
            <Label>Points per {currency} Spent</Label>
            <Input
              type="number"
              value={draft.points_per_currency}
              onChange={(e) => set({ points_per_currency: e.target.value })}
              min="0.1"
              step="0.1"
            />
            <p className="text-xs text-gray-500">How many points customers earn per currency unit</p>
          </div>

          <div className="space-y-2">
            <Label>Minimum Order Amount</Label>
            <Input
              type="number"
              value={draft.minimum_order_amount}
              onChange={(e) => set({ minimum_order_amount: e.target.value })}
              min="0"
            />
            <p className="text-xs text-gray-500">Minimum order to earn points ({currency})</p>
          </div>

          <div className="space-y-2">
            <Label>Points Expiry (Days)</Label>
            <Input
              type="number"
              value={draft.points_expiry_days}
              onChange={(e) => set({ points_expiry_days: e.target.value })}
              min="0"
            />
            <p className="text-xs text-gray-500">0 = Points never expire</p>
          </div>
        </div>

        {/* Bonus Points */}
        <div className="border-t pt-6">
          <h3 className="text-lg font-semibold mb-4">Bonus Points</h3>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-green-600" />
                Welcome Bonus
              </Label>
              <Input
                type="number"
                value={draft.welcome_bonus_points}
                onChange={(e) => set({ welcome_bonus_points: e.target.value })}
                min="0"
              />
              <p className="text-xs text-gray-500">Points for first-time customers</p>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                Birthday Bonus
              </Label>
              <Input
                type="number"
                value={draft.birthday_bonus_points}
                onChange={(e) => set({ birthday_bonus_points: e.target.value })}
                min="0"
              />
              <p className="text-xs text-gray-500">Points on customer birthday</p>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Users className="w-4 h-4 text-purple-600" />
                Referral Bonus
              </Label>
              <Input
                type="number"
                value={draft.referral_bonus_points}
                onChange={(e) => set({ referral_bonus_points: e.target.value })}
                min="0"
              />
              <p className="text-xs text-gray-500">Points for referrals</p>
            </div>
          </div>
        </div>

        {/* Tier System */}
        <div className="border-t pt-6">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-lg font-semibold">Tier System</h3>
              <p className="text-sm text-gray-600">
                A member sits on the highest tier their current points balance reaches —
                redeeming or expiring points can move them back down.
              </p>
            </div>
            <Switch
              checked={draft.tier_system_enabled}
              onCheckedChange={(checked) => set({ tier_system_enabled: checked })}
            />
          </div>

          {draft.tier_system_enabled && (
            editingTiers ? (
              <TierEditor
                tiers={editingTiers}
                saving={saveTiersMutation.isPending}
                onCancel={() => setEditingTiers(null)}
                onSave={(next) => saveTiersMutation.mutate(next)}
              />
            ) : (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingTiers(sortedTiers(program.tiers))}
                  >
                    <Edit2 className="w-3 h-3 mr-2" />
                    Edit tiers
                  </Button>
                </div>
                <div className="grid md:grid-cols-3 gap-4">
                  {sortedTiers(program.tiers).map((tier, idx) => (
                    <Card key={idx} className={`border-2 ${
                      tier.name === 'Gold' ? 'border-yellow-500 bg-yellow-50' :
                      tier.name === 'Silver' ? 'border-gray-400 bg-gray-50' :
                      'border-orange-500 bg-orange-50'
                    }`}>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Award className="w-5 h-5" />
                          {tier.name}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 text-sm">
                        <p><strong>Min Points:</strong> {tier.min_points}</p>
                        <p>
                          <strong>Multiplier:</strong> {tier.points_multiplier}x
                          <span className="block text-[11px] text-green-700">Applied to points earned</span>
                        </p>
                        {tier.benefits && (
                          <p className="text-gray-600">
                            {tier.benefits}
                            <span className="block text-[11px] text-gray-400">
                              Perk shown to customers — not enforced by the system
                            </span>
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )
          )}
        </div>
      </CardContent>
    </Card>
  );
}