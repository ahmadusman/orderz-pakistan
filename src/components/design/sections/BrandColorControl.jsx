import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { BRAND_PRESETS, deriveBrandTokens, normalizeHex } from '@/lib/brandPalette';

// Brand colour for the WHOLE app. `primary_color` is the one source of truth —
// Classic, Foodgo and the web menu all read it — so this control writes that
// field and nothing else. The supporting tokens underneath are derived by
// lib/brandPalette.deriveBrandTokens; the vendor never picks them by hand.
export default function BrandColorControl({ value, onChange }) {
  const current = normalizeHex(value) || BRAND_PRESETS[0].hex;
  const [draft, setDraft] = useState(current);
  const [error, setError] = useState('');

  // Keep the text field in step with the draft when it changes from elsewhere
  // (preset click, palette apply, undo) — the vendor's own typing is kept.
  useEffect(() => {
    setDraft(current);
    setError('');
  }, [current]);

  const tokens = deriveBrandTokens(current);

  const pick = (raw) => {
    const hex = normalizeHex(raw);
    if (!hex) return;
    setError('');
    onChange(hex);
  };

  const onText = (raw) => {
    setDraft(raw);
    const hex = normalizeHex(raw);
    setError(hex ? '' : 'Enter a hex colour, e.g. #E2A200');
    if (hex) onChange(hex);
  };

  return (
    <div className="rounded-lg border p-3 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">Brand colour</p>
        <span className="text-[11px] text-muted-foreground">Applies to every layout</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {BRAND_PRESETS.map((preset) => {
          const selected = preset.hex === current;
          return (
            <button
              key={preset.hex}
              type="button"
              onClick={() => pick(preset.hex)}
              title={`${preset.name} ${preset.hex}`}
              aria-label={`${preset.name} ${preset.hex}`}
              aria-pressed={selected}
              className={`relative h-8 w-8 rounded-full border transition ${selected ? 'ring-2 ring-offset-2 ring-blue-500' : 'hover:scale-105'}`}
              style={{ backgroundColor: preset.hex }}
            >
              {selected && <Check className="absolute inset-0 m-auto h-4 w-4" style={{ color: deriveBrandTokens(preset.hex).onBrand }} />}
            </button>
          );
        })}

        <span className="mx-1 h-6 w-px bg-border" aria-hidden />

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Custom
          <input
            type="color"
            value={current}
            onChange={(e) => pick(e.target.value)}
            aria-label="Pick a custom brand colour"
            className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5"
          />
        </label>
        <input
          type="text"
          value={draft}
          onChange={(e) => onText(e.target.value)}
          onBlur={() => { if (!normalizeHex(draft)) { setDraft(current); setError(''); } }}
          placeholder="#E2A200"
          aria-label="Brand colour hex"
          spellCheck={false}
          className={`h-8 w-24 rounded-md border px-2 text-xs font-mono uppercase ${error ? 'border-red-400' : ''}`}
        />
      </div>

      {error && <p className="text-[11px] text-red-600">{error}</p>}

      {/* Everything below is derived from the chosen colour, never edited. */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span
          className="rounded-md px-2 py-1 font-semibold"
          style={{ backgroundColor: tokens.brand, color: tokens.onBrand }}
        >
          {tokens.brand}
        </span>
        <span className="rounded-md px-2 py-1 font-semibold text-white" style={{ backgroundColor: tokens.brand2 }}>
          shade {tokens.brand2}
        </span>
        <span>text on brand: {tokens.onBrand}</span>
      </div>
    </div>
  );
}