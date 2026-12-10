import React from 'react';
import { HeartHandshake } from 'lucide-react';
import {
  presetsFor, tipSettingsOf, tipBaseCents, tipCentsForPercent,
  toCents, fromCents,
} from '@/lib/tipMath';

/**
 * The customer tip picker for online checkout (web menu + app menu).
 *
 * - Hidden entirely when the store's tips are off (plan-gated server-side too —
 *   the picker agreeing with the server is what makes a percent tip impossible
 *   to forge).
 * - Nothing is preselected unless the vendor set a default preset.
 * - Pickup orders get the vendor's pickup presets (often lower / incl. 0).
 * - Percent presets show the live dollar amount for THIS cart (base =
 *   subtotal − discount, + tax only when the vendor's basis is post_tax).
 * - "No tip" is always available; custom dollar amount when the vendor allows.
 * - Tax is never touched: a voluntary tip is not taxable (the server enforces
 *   this — this picker only picks, it never edits the tax line).
 */
export default function TipSelector({
  profile, deliveryType,
  subtotal, discountAmount, taxAmount,
  currency,
  value,            // { tip_type, tip_percent, tip_fixed } from orderForm
  onChange,         // (next) => void — writes back into orderForm
  title = 'Add a tip',
  subtitle = '100% goes to your server or courier',
}) {
  const settings = tipSettingsOf(profile);
  if (!settings.tips_enabled_online) return null;

  const presets = presetsFor(settings, deliveryType);
  const base = tipBaseCents(subtotal, discountAmount, taxAmount, settings.tip_basis);
  const amountFor = (pct) => fromCents(tipCentsForPercent(base, pct));
  const selected = (pct) => value.tip_type === 'percent' && Number(value.tip_percent) === pct;
  const isNone = value.tip_type !== 'percent' && value.tip_type !== 'fixed';
  const isCustom = value.tip_type === 'fixed';
  const currentAmount = isCustom ? Math.max(0, toCents(Number(value.tip_fixed) || 0)) / 100 : 0;

  const pick = (next) => onChange({ tip_type: next.tip_type, tip_percent: next.tip_percent ?? null, tip_fixed: next.tip_fixed ?? null });

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-start gap-2">
        <HeartHandshake className="w-4 h-4 mt-0.5 text-gray-500" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs text-gray-500">{subtitle}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {presets.filter((p) => p > 0).map((pct) => (
          <button
            key={pct}
            type="button"
            onClick={() => pick({ tip_type: 'percent', tip_percent: pct })}
            className={`px-3 py-2 rounded-lg border text-sm transition-colors ${selected(pct) ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
          >
            {pct}% {amountFor(pct) > 0 && <span className="opacity-70">· {currency} {amountFor(pct).toFixed(2)}</span>}
          </button>
        ))}
        <button
          type="button"
          onClick={() => pick({ tip_type: 'none' })}
          className={`px-3 py-2 rounded-lg border text-sm transition-colors ${isNone ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
        >
          No tip
        </button>
      </div>
      {settings.allow_custom_tip && (
        <div className="flex items-center gap-2 pt-1">
          <span className="text-xs text-gray-500 whitespace-nowrap">Custom tip</span>
          <div className="relative flex-1 max-w-[160px]">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">{currency}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={isCustom ? (value.tip_fixed ?? '') : ''}
              onFocus={() => { if (!isCustom) pick({ tip_type: 'fixed', tip_fixed: '' }); }}
              onChange={(e) => {
                const raw = e.target.value === '' ? '' : Math.max(0, parseFloat(e.target.value) || 0);
                pick({ tip_type: 'fixed', tip_fixed: raw });
              }}
              className="w-full rounded-lg border pl-9 pr-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
              placeholder="0.00"
            />
          </div>
        </div>
      )}
      {isCustom && currentAmount > 0 && (
        <p className="text-xs text-gray-500">Adds {currency} {currentAmount.toFixed(2)} to your total (not taxed).</p>
      )}
    </div>
  );
}