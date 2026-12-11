import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { CheckCircle2, Plus, X } from 'lucide-react';

// FBR sandbox testing checklist. FBR requires a vendor's sandbox token to pass
// its scenario set before issuing a production token, so the vendor records here
// which scenario IDs have already passed. The list is saved with the rest of the
// FBR settings (VendorPaymentCredentials — server-side only).
const idOf = (s) => String(s?.scenario_id ?? s ?? '');

export default function FbrSandboxChecklist({ scenarios = [], onChange }) {
  const [draft, setDraft] = useState('');
  const list = (Array.isArray(scenarios) ? scenarios : []).map((s) => ({
    scenario_id: idOf(s),
    recorded_at: s?.recorded_at || '',
  }));

  const add = () => {
    const id = draft.trim().toUpperCase();
    setDraft('');
    if (!id || list.some((s) => s.scenario_id.toUpperCase() === id)) return;
    onChange([...list, { scenario_id: id, recorded_at: new Date().toISOString() }]);
  };

  const remove = (id) => onChange(list.filter((s) => s.scenario_id !== id));

  return (
    <div className="rounded-lg border p-4 space-y-3">
      <div>
        <h3 className="font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-green-600" />
          FBR sandbox testing
        </h3>
        <p className="text-sm text-gray-600">
          Pass FBR's required scenarios before requesting your production token. Record each
          scenario ID here once FBR's sandbox accepts it.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder="Scenario ID — e.g. SN001"
          className="max-w-[240px]"
        />
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={!draft.trim()}>
          <Plus className="w-4 h-4 mr-1" />
          Record as passed
        </Button>
      </div>

      {list.length ? (
        <div className="flex flex-wrap gap-2">
          {list.map((s) => (
            <span
              key={s.scenario_id}
              className="inline-flex items-center gap-1 rounded-full bg-green-50 text-green-800 border border-green-200 px-2.5 py-1 text-xs font-medium"
            >
              {s.scenario_id}
              <button
                type="button"
                onClick={() => remove(s.scenario_id)}
                className="text-green-700/70 hover:text-green-900"
                aria-label={`Remove ${s.scenario_id}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-xs text-gray-500">No scenarios recorded yet.</p>
      )}

      <p className="text-xs text-gray-500">Recorded with your FBR settings when you save.</p>
    </div>
  );
}