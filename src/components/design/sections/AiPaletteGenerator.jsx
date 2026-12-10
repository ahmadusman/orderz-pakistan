import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { base44 } from '@/api/base44Client';
import { detectCuisineRegion } from '@/lib/cuisineDetection';
import { colorName, colorsFromImage, deriveBrandTokens, normalizeHex } from '@/lib/brandPalette';

// "Generate palette" for the Classic design area. Both modes hand back a set of
// CANDIDATE PRIMARY brand colours — the whole theme derives from that one colour
// (lib/brandPalette.deriveBrandTokens), so no extra theme colours are introduced.
//
//   describe  → LLM, seeded from the vendor's cuisine so one tap works
//   logo      → the vendor's own logo, read client-side (no model call)
//
// Tapping a candidate previews it on the live Classic phone (the caller runs it
// through the same derive step); Apply writes it to primary_color.
const PALETTE_SCHEMA = {
  type: 'object',
  properties: {
    palette: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, hex: { type: 'string' } },
        required: ['name', 'hex'],
      },
    },
  },
  required: ['palette'],
};

export default function AiPaletteGenerator({ vendor, menuItems = [], config = {}, onPreview, onApply }) {
  const [mode, setMode] = useState('describe');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [selected, setSelected] = useState(null);
  const logoUrl = vendor?.vendor_logo_url || '';

  // Seed the description from the vendor's cuisine type, so "Generate" works
  // without typing. Edited text stays as the vendor wrote it.
  const seed = useMemo(() => {
    const { cuisine } = detectCuisineRegion(vendor || {}, menuItems, config || {});
    const word = cuisine && cuisine !== 'Mixed' ? cuisine : 'restaurant';
    return `modern ${word} restaurant`;
  }, [vendor, menuItems, config]);
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (seeded) return;
    setDescription(seed);
    setSeeded(true);
  }, [seeded, seed]);

  const reset = () => { setError(''); setCandidates([]); setSelected(null); };

  const keepValid = (list) => {
    const seen = new Set();
    return list.reduce((acc, entry) => {
      const hex = normalizeHex(entry?.hex);
      if (!hex || seen.has(hex)) return acc;
      seen.add(hex);
      acc.push({ hex, name: String(entry?.name || '').trim() || colorName(hex) });
      return acc;
    }, []);
  };

  const generateFromDescription = async () => {
    const text = description.trim() || seed;
    setBusy(true);
    reset();
    try {
      const res = await base44.integrations.Core.InvokeLLM({
        prompt: `You are a brand designer for a restaurant ordering app. Suggest 5-6 candidate PRIMARY brand colours for: "${text}".
Each colour becomes the restaurant's single brand colour: it fills the menu header, buttons and price badges, while a darkened shade of it (derived automatically) forms the gradient and the text on it is auto-picked for contrast.
Pick warm, appetising, saturated but not neon colours that look premium on a phone screen. Give each an evocative one-word name (e.g. Saffron, Terracotta, Basil).
Return strict JSON only: {"palette":[{"name":"Saffron","hex":"#E2A200"}]}. Every hex must be a 6-digit #RRGGBB value. No other text.`,
        response_json_schema: PALETTE_SCHEMA,
      });
      const list = keepValid(Array.isArray(res?.palette) ? res.palette : []);
      if (!list.length) throw new Error('empty palette');
      setCandidates(list);
    } catch {
      setError('Could not build a palette just now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const generateFromLogo = async () => {
    setBusy(true);
    reset();
    try {
      const list = keepValid(await colorsFromImage(logoUrl, 6));
      if (!list.length) {
        setError('Your logo is mostly neutral, so there were no colours to lift. Describe your restaurant instead.');
      } else {
        setCandidates(list);
      }
    } catch {
      setError('Could not read your logo image. Describe your restaurant instead.');
    } finally {
      setBusy(false);
    }
  };

  const run = () => (mode === 'logo' ? generateFromLogo() : generateFromDescription());

  const choose = (candidate) => {
    setSelected(candidate.hex);
    onPreview?.(candidate.hex, `${candidate.name} palette`);
  };

  const apply = () => {
    if (!selected) return;
    onApply?.(selected, candidates.find((c) => c.hex === selected)?.name || 'custom');
  };

  const previewTokens = selected ? deriveBrandTokens(selected) : null;

  return (
    <div className="rounded-lg border p-3 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">Brand palette</p>
        <span className="text-[11px] text-muted-foreground">One colour, whole theme</span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'describe', label: 'From a description' },
          { id: 'logo', label: 'From logo' },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={m.id === 'logo' && !logoUrl}
            onClick={() => { setMode(m.id); reset(); }}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${mode === m.id ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 hover:border-gray-300'} disabled:opacity-40`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'describe' ? (
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          placeholder="modern Chinese restaurant"
          className="w-full rounded-md border px-2.5 py-2 text-xs"
        />
      ) : (
        <p className="text-xs text-muted-foreground">
          {logoUrl
            ? 'We read the dominant colours straight from your logo — no AI guess.'
            : 'Upload a logo in Brand first, then we can lift its colours.'}
        </p>
      )}

      <Button type="button" size="sm" onClick={run} disabled={busy || (mode === 'logo' && !logoUrl)}>
        {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1.5" />}
        {busy ? 'Generating…' : 'Generate palette'}
      </Button>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2">
          <p className="text-[11px] text-amber-800">{error}</p>
          <Button type="button" size="sm" variant="outline" onClick={run} disabled={busy}>Retry</Button>
        </div>
      )}

      {candidates.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {candidates.map((c) => {
              const tokens = deriveBrandTokens(c.hex);
              const selectedSwatch = selected === c.hex;
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => choose(c)}
                  aria-pressed={selectedSwatch}
                  className={`w-[74px] overflow-hidden rounded-md border text-left transition ${selectedSwatch ? 'ring-2 ring-offset-1 ring-blue-500' : 'hover:border-gray-400'}`}
                >
                  <span className="flex h-9 items-center justify-center text-[10px] font-bold" style={{ backgroundColor: tokens.brand, color: tokens.onBrand }}>
                    Aa
                  </span>
                  <span className="block h-2" style={{ backgroundColor: tokens.brand2 }} />
                  <span className="block px-1.5 py-1">
                    <span className="block truncate text-[10px] font-semibold">{c.name}</span>
                    <span className="block text-[9px] uppercase text-muted-foreground">{c.hex}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              {previewTokens
                ? `Previewing ${selected} on the phone — shade ${previewTokens.brand2}, text ${previewTokens.onBrand}`
                : 'Tap a colour to preview it on the phone.'}
            </p>
            <Button type="button" size="sm" onClick={apply} disabled={!selected}>Apply</Button>
          </div>
        </div>
      )}
    </div>
  );
}