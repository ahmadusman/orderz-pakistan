import React from 'react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { choiceNeedsDecision } from './extractMenu';

// Review editing for one item's option groups: group name, pick-one vs
// pick-any, required, and per choice the name, price and the critical
// "replaces vs adds" setting. Choices without a setting are flagged and block
// import — the two settings produce different checkout totals.

const PRICE_TYPES = [
  { value: 'absolute', label: 'Replaces price' },
  { value: 'add', label: 'Adds to price' },
];

export default function OptionGroupsEditor({ row, currency, onPatch }) {
  const groups = row.option_groups || [];
  if (!groups.length) return null;

  const patchGroups = (updater) => onPatch(row.uid, { option_groups: updater(groups) });
  const patchGroup = (gi, patch) =>
    patchGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, ...patch } : g)));
  const patchChoice = (gi, ci, patch) =>
    patchGroups((gs) =>
      gs.map((g, i) =>
        i === gi
          ? { ...g, choices: (g.choices || []).map((c, j) => (j === ci ? { ...c, ...patch } : c)) }
          : g
      )
    );
  const addChoice = (gi) =>
    patchGroups((gs) =>
      gs.map((g, i) =>
        i === gi ? { ...g, choices: [...(g.choices || []), { name: '', price_type: 'add', price: null }] } : g
      )
    );
  const removeChoice = (gi, ci) =>
    patchGroups((gs) =>
      gs.map((g, i) => (i === gi ? { ...g, choices: (g.choices || []).filter((_, j) => j !== ci) } : g))
    );
  const removeGroup = (gi) => patchGroups((gs) => gs.filter((_, i) => i !== gi));

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        Option groups for “{row.name || 'this item'}”
      </p>
      {groups.map((g, gi) => (
        <div key={gi} className="rounded-lg border border-gray-200 bg-white p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Group name"
              value={g.name}
              onChange={(e) => patchGroup(gi, { name: e.target.value })}
              className="h-8 text-sm w-44"
            />
            <select
              aria-label="Selection type"
              value={g.type}
              onChange={(e) => patchGroup(gi, { type: e.target.value })}
              className="h-8 text-sm border border-gray-200 rounded-md px-2 bg-white"
            >
              <option value="single">Pick one</option>
              <option value="multi">Pick any</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                checked={!!g.required}
                onChange={(e) => patchGroup(gi, { required: e.target.checked })}
              />
              Required
            </label>
            <button
              type="button"
              onClick={() => removeGroup(gi)}
              aria-label={`Delete group ${g.name || 'untitled'}`}
              className="ml-auto text-gray-400 hover:text-red-600 p-1"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-gray-100 border border-gray-100 rounded-md">
            {(g.choices || []).map((c, ci) => (
              <div key={ci} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
                <Input
                  aria-label="Choice name"
                  value={c.name}
                  onChange={(e) => patchChoice(gi, ci, { name: e.target.value })}
                  className="h-8 text-sm w-40"
                />
                <Input
                  aria-label="Choice price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={c.price === null || c.price === undefined ? '' : c.price}
                  onChange={(e) =>
                    patchChoice(gi, ci, { price: e.target.value === '' ? null : Number(e.target.value) })
                  }
                  className="h-8 text-sm w-24 tabular-nums"
                  placeholder={c.price_type === 'add' ? `${currency} free` : `${currency} ?`}
                />
                <div className="inline-flex rounded-md border border-gray-200 overflow-hidden">
                  {PRICE_TYPES.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => patchChoice(gi, ci, { price_type: t.value })}
                      className={`px-2 py-1 text-xs ${
                        c.price_type === t.value
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {choiceNeedsDecision(c) && (
                  <Badge variant="outline" className="bg-amber-100 border-amber-300 text-amber-800 text-[10px]">
                    <AlertTriangle className="w-2.5 h-2.5 mr-0.5" />
                    {c.price_type ? 'Needs a price' : 'Choose: replaces or adds'}
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={() => removeChoice(gi, ci)}
                  aria-label={`Delete choice ${c.name || 'untitled'}`}
                  className="text-gray-400 hover:text-red-600 p-1 ml-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => addChoice(gi)}
              className="flex items-center gap-1 text-xs text-blue-700 hover:text-blue-900 px-2 py-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add choice
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}