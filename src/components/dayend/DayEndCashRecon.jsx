import React from 'react';
import { formatMoney } from '@/lib/businessDay';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

// Step 2 — cash reconciliation. Never silently adjusts; a visible variance with
// a required note (when above tolerance) is the correct outcome.
export default function DayEndCashRecon({ data, values, onChange }) {
  const { currency, settings, cash } = data;
  const expected = cash.expectedCash;
  const opening = Number(values.opening_float) || 0;
  const counted = Number(values.counted_cash) || 0;
  const variance = counted - (expected + opening);
  const tolerance = Math.min(Math.abs(expected + opening) * (settings.cash_tolerance_pct / 100), settings.cash_tolerance_flat);
  const withinTolerance = Math.abs(variance) <= tolerance;
  const overShort = variance > 0 ? 'over' : variance < 0 ? 'short' : 'none';

  const set = (field) => (e) => onChange({ ...values, [field]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="bg-gray-50 rounded-lg p-4 space-y-1.5 text-sm">
        <div className="flex justify-between"><span className="text-gray-600">Cash sales (net of refunds, incl. delivery fees)</span><span className="font-medium">{formatMoney(currency, cash.cashOrderTotal)}</span></div>
        {settings.rider_reconciliation_enabled && cash.unreturnedRiderCash > 0 && (
          <div className="flex justify-between"><span className="text-gray-600">Less unreturned rider cash</span><span className="font-medium">−{formatMoney(currency, cash.unreturnedRiderCash)}</span></div>
        )}
        <div className="flex justify-between pt-2 border-t border-gray-200"><span className="font-semibold text-gray-800">Expected till cash</span><span className="font-bold text-gray-900">{formatMoney(currency, expected)}</span></div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="opening">Opening float</Label>
          <Input id="opening" type="number" step="0.01" value={values.opening_float} onChange={set('opening_float')} placeholder="0" />
          <p className="text-xs text-gray-400 mt-1">Defaults to yesterday's closing float.</p>
        </div>
        <div>
          <Label htmlFor="counted">Counted cash</Label>
          <Input id="counted" type="number" step="0.01" value={values.counted_cash} onChange={set('counted_cash')} placeholder="0" />
        </div>
      </div>

      {/* Variance */}
      <div className={`rounded-lg p-4 border ${withinTolerance ? 'border-gray-200 bg-gray-50' : 'border-amber-300 bg-amber-50'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {withinTolerance ? <CheckCircle2 className="w-5 h-5 text-gray-500" /> : <AlertTriangle className="w-5 h-5 text-amber-600" />}
            <span className="font-semibold text-gray-800">
              Variance: {formatMoney(currency, variance)} {overShort !== 'none' && `(${overShort})`}
            </span>
          </div>
          <span className={`text-xs ${withinTolerance ? 'text-gray-500' : 'text-amber-700'}`}>
            {withinTolerance ? `Within tolerance (±${formatMoney(currency, tolerance)})` : `Above tolerance (±${formatMoney(currency, tolerance)})`}
          </span>
        </div>
        {!withinTolerance && (
          <div className="mt-3">
            <Label htmlFor="note">Explanation required</Label>
            <textarea id="note" className="mt-1 w-full rounded-md border border-amber-300 px-3 py-2 text-sm" rows={2} value={values.variance_notes} onChange={set('variance_notes')} placeholder="Explain the cash difference before closing" />
          </div>
        )}
      </div>

      {/* Rider cash */}
      {settings.rider_reconciliation_enabled && cash.riders.length > 0 && (
        <div className="border border-gray-200 rounded-lg p-4">
          <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Rider cash</h4>
          {cash.riders.map((r) => (
            <div key={r.id} className="flex justify-between py-1.5 text-sm border-b border-gray-100 last:border-0">
              <span className="text-gray-600">{r.name}</span>
              <span className={r.returned ? 'text-gray-900' : 'text-amber-600 font-medium'}>
                {formatMoney(currency, r.holds)} {r.returned ? '· returned' : '· NOT returned'}
              </span>
            </div>
          ))}
        </div>
      )}

      <div>
        <Label htmlFor="closing">Closing float (stays in till for tomorrow)</Label>
        <Input id="closing" type="number" step="0.01" value={values.closing_float} onChange={set('closing_float')} placeholder="0" />
      </div>
    </div>
  );
}