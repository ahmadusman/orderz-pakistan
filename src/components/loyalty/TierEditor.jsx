import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Award, Plus, Trash2, AlertCircle } from 'lucide-react';

// The vendor's TIER LADDER editor: thresholds, multipliers and the perk text.
//
// Rows stay where they are while editing (a threshold typed into a sorted list
// would make the row jump under the cursor); the ladder is ordered by min_points
// when it is SAVED, which is the order the server ranks members in.
//
// Only the multiplier changes behaviour — it scales the points a member earns.
// `benefits` is shown to customers as a perk and nothing acts on it, so it is
// labelled as such here rather than presented as a guarantee.

const clampTier = (tier) => ({
  name: String(tier?.name || '').trim(),
  min_points: Math.max(0, Math.trunc(Number(tier?.min_points) || 0)),
  points_multiplier: Number(tier?.points_multiplier) > 0 ? Number(tier.points_multiplier) : 1,
  benefits: String(tier?.benefits || ''),
});

const sortLadder = (tiers) =>
  [...tiers].sort((a, b) => a.min_points - b.min_points);

export default function TierEditor({ tiers, onSave, onCancel, saving = false }) {
  const [draft, setDraft] = useState(() =>
    (Array.isArray(tiers) ? tiers : []).map(clampTier)
  );

  const update = (index, patch) =>
    setDraft(draft.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)));

  const addTier = () => {
    const highest = draft.reduce((max, t) => Math.max(max, t.min_points), 0);
    setDraft([
      ...draft,
      { name: '', min_points: highest + 500, points_multiplier: 1, benefits: '' },
    ]);
  };

  const removeTier = (index) => setDraft(draft.filter((_, i) => i !== index));

  const invalid = draft.length === 0 || draft.some((t) => !t.name || t.points_multiplier <= 0);

  const save = () => {
    if (invalid) return;
    const ladder = sortLadder(draft.map(clampTier));
    // The lowest rung must start at 0, or a member between 0 and the first
    // threshold would have no tier at all.
    if (ladder[0].min_points !== 0) ladder[0] = { ...ladder[0], min_points: 0 };
    onSave(ladder);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-purple-50 border border-purple-200 p-3 text-sm text-purple-900">
        A member's tier is the highest rung their <strong>current points balance</strong> reaches,
        so tiers move up as points are earned and back down when points are redeemed or expire.
        The tier names are what customers see on their card.
      </div>

      {draft.map((tier, index) => (
        <Card key={index} className="border-2 border-purple-200">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Award className="w-4 h-4" />
                {tier.name || `Tier ${index + 1}`}
              </CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => removeTier(index)}
                disabled={draft.length <= 1}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Tier name</Label>
                <Input
                  value={tier.name}
                  onChange={(e) => update(index, { name: e.target.value })}
                  placeholder="Silver"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Minimum points</Label>
                <Input
                  type="number"
                  min="0"
                  value={tier.min_points}
                  onChange={(e) => update(index, { min_points: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Points multiplier</Label>
                <Input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={tier.points_multiplier}
                  onChange={(e) => update(index, { points_multiplier: parseFloat(e.target.value) || 0 })}
                />
                <p className="text-[11px] text-green-700">Applied to every point earned</p>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Perk description</Label>
              <Input
                value={tier.benefits}
                onChange={(e) => update(index, { benefits: e.target.value })}
                placeholder="1.5x points + exclusive offers"
              />
              <p className="text-[11px] text-gray-500">
                Shown to customers as a perk. Only the multiplier changes how points are earned.
              </p>
            </div>
          </CardContent>
        </Card>
      ))}

      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={addTier}>
          <Plus className="w-4 h-4 mr-2" />
          Add tier
        </Button>
        <p className="text-xs text-gray-500">
          Saved order: {sortLadder(draft).map((t) => `${t.name || '—'} (${t.min_points})`).join(' → ')}
        </p>
      </div>

      {invalid && (
        <p className="text-sm text-red-600 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          Every tier needs a name and a multiplier above 0.
        </p>
      )}

      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button
          className="flex-1 bg-purple-600 hover:bg-purple-700"
          onClick={save}
          disabled={invalid || saving}
        >
          {saving ? 'Saving…' : 'Save tiers & re-tier members'}
        </Button>
      </div>
    </div>
  );
}