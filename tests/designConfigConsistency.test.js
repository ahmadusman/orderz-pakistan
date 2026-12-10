import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { DESIGN_SETTINGS_BY_ID, OPTION_SETS } from '../base44/shared/designSettingsRegistry';
import { resolveLayoutVariant } from '../src/lib/layoutResolver';
import { DEPRECATED_KEYS } from '../base44/shared/designTemplateValidation';

// Regression suite for the "unregistered key blocks the save / silently drops
// on write" fault class. Three rounds of this fault shipped before these tests
// existed (carousel_interval in both SPEC and DEPRECATED; 12 controls writing
// unregistered keys; the entity schema missing ~50 registered keys; an AI
// video-header feature writing header_video_cuisine/region/style). Each test
// below would have caught its respective fault at build time.
//
// Sources of truth:
//   - Registry:        base44/shared/designSettingsRegistry.ts  (DESIGN_SETTINGS_BY_ID)
//   - Deprecated set:  base44/shared/designTemplateValidation.ts (DEPRECATED_KEYS)
//   - Entity schema:   base44/entities/PublicVendorProfile.jsonc (design_config.properties)

const REPO_ROOT = path.resolve(__dirname, '..');

// --- Parse the jsonc entity schema to get the declared design_config keys ---
function readDesignConfigSchemaKeys() {
  const raw = fs.readFileSync(path.join(REPO_ROOT, 'base44/entities/PublicVendorProfile.jsonc'), 'utf8');
  const dcStart = raw.indexOf('"design_config"');
  const propsStart = raw.indexOf('"properties"', dcStart);
  const block = raw.slice(propsStart, raw.indexOf('\n    },', propsStart + 10));
  return new Set((block.match(/"([a-z_][a-z0-9_]*)"\s*:\s*\{/g) || []).map((m) => m.match(/"([a-z_][a-z0-9_]*)"/)[1]));
}

// --- Statically derive every key a Design Studio component writes to design_config ---
// Components write via sc({ key: v }) or setConfig({ key: v }) (and a few arrow
// variants). We brace-match the first object argument and collect top-level
// literal keys (depth 1, excluding spreads and non-design keys). This is a
// conservative superset: it may flag a key, never miss one that uses these
// setters — which is exactly the surface that persists to design_config.
const SETTERS = ['sc', 'setConfig', 'updateConfig', 'setDraft', 'applyDesignPatch', 'patchConfig'];
const WRITE_RE = new RegExp('\\b(' + SETTERS.join('|') + ')\\s*\\(', 'g');
const NON_KEYS = new Set([
  'return', 'default', 'type', 'properties', 'description', 'key', 'label', 'value', 'hint',
  'options', 'min', 'max', 'step', 'src', 'alt', 'className', 'style', 'onClick', 'onChange',
  'onCheckedChange', 'disabled', 'checked', 'id', 'name', 'placeholder', 'ref', 'children',
  'target', 'e', 'v', 'prev', 'data', 'config', 'patch', 'fontFamily',
]);

// PromoBannerEditor's config/setConfig operate on a banner's promo_config object
// (saved to vendor_banners), NOT design_config — its keys are not design keys.
const EXCLUDE_FILES = new Set(['src/components/design/PromoBannerEditor.jsx']);

function braceBlock(src, openIdx) {
  let depth = 0, k = openIdx;
  while (k < src.length) {
    const ch = src[k];
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return src.slice(openIdx, k + 1); }
    if (ch === "'" || ch === '"' || ch === '`') { const q = ch; k++; while (k < src.length && src[k] !== q) { if (src[k] === '\\') k++; k++; } }
    k++;
  }
  return null;
}

function depthOneKeys(block) {
  const keys = new Set();
  let depth = 0, i = 0;
  while (i < block.length) {
    const ch = block[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === "'" || ch === '"' || ch === '`') { const q = ch; i++; while (i < block.length && block[i] !== q) { if (block[i] === '\\') i++; i++; } i++; continue; }
    else if (depth === 1 && /[a-zA-Z_$]/.test(ch)) {
      const m = block.slice(i).match(/^([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/);
      if (m && block[i - 1] !== '.') {
        const key = m[1];
        if (!NON_KEYS.has(key) && !/^[A-Z]/.test(key) && key.length > 2) keys.add(key);
        i += m[0].length; continue;
      }
    }
    i++;
  }
  return keys;
}

function collectWrittenKeys() {
  const roots = ['src/components/design', 'src/components/menu', 'src/components/onboarding', 'src/components/admin/templates', 'src/pages/DesignStudio.jsx'];
  const files = [];
  const walk = (d) => {
    if (fs.statSync(d).isDirectory()) for (const f of fs.readdirSync(d)) walk(path.join(d, f));
    else if (/\.(jsx?|tsx?)$/.test(d)) files.push(d);
  };
  walk(path.join(REPO_ROOT, roots[0]));
  for (const r of roots.slice(1)) { try { walk(path.join(REPO_ROOT, r)); } catch {} }

  const byKey = new Map();
  for (const f of files) {
    const rel = f.replace(REPO_ROOT + '/', '');
    if (EXCLUDE_FILES.has(rel)) continue;
    const src = fs.readFileSync(f, 'utf8');
    let m;
    WRITE_RE.lastIndex = 0;
    while ((m = WRITE_RE.exec(src))) {
      let j = m.index + m[0].length;
      while (j < src.length && /\s/.test(src[j])) j++;
      let openIdx = -1;
      if (src[j] === '{') openIdx = j;
      else { const am = src.slice(j).match(/^([A-Za-z_$][\w$]*)\s*=>\s*\(?\s*\{/); if (am) openIdx = j + am[0].length - 1; }
      if (openIdx === -1) continue;
      const block = braceBlock(src, openIdx);
      if (!block) continue;
      for (const key of depthOneKeys(block)) {
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(`${rel}:${src.slice(0, m.index).split('\n').length}`);
      }
    }
  }
  return byKey;
}

describe('design_config consistency — prevents the unregistered-key save-blocker class', () => {
  const schemaKeys = readDesignConfigSchemaKeys();
  const registryKeys = new Set(Object.keys(DESIGN_SETTINGS_BY_ID));

  it('(a) every registry key is declared in the PublicVendorProfile.design_config schema', () => {
    // A registry key missing from the entity schema is silently dropped by the
    // DB on every save — the exact "web_* settings not persisting" bug. This
    // test would have caught the ~50-key schema gap immediately.
    const missing = [...registryKeys].filter((k) => !schemaKeys.has(k));
    expect(missing, `Registry keys not declared in entity schema (would be silently dropped on save): ${missing.join(', ')}`).toEqual([]);
  });

  it('(b) no key is in both the registry and DEPRECATED_KEYS', () => {
    // A key in both sets is validated by the registry AND stripped by the
    // sanitizer — so it can never persist. This is the carousel_interval fault.
    const overlap = [...registryKeys].filter((k) => DEPRECATED_KEYS.has(k));
    expect(overlap, `Keys in both registry SPEC and DEPRECATED_KEYS (stripped on save despite being a real setting): ${overlap.join(', ')}`).toEqual([]);
  });

  it('(c) every key written by a Design Studio component is registered or deprecated', () => {
    // Any key a control writes that is neither in the registry nor deprecated
    // hard-errors the save gate (validateTemplateConfig) — the video-header
    // header_video_cuisine/region/style fault. This statically derives the
    // written-key set so a new control writing an unregistered key fails here.
    const written = collectWrittenKeys();
    const unregistered = [];
    for (const [key, where] of written) {
      if (!registryKeys.has(key) && !DEPRECATED_KEYS.has(key)) {
        unregistered.push(`${key}  (written at ${where[0]})`);
      }
    }
    expect(unregistered, `Keys written by Design Studio components that are neither registered nor deprecated (would block the save): \n  - ${unregistered.join('\n  - ')}`).toEqual([]);
  });

  it('(d) the layout resolver validates against the registry option sets (single source of truth)', () => {
    // resolveLayoutVariant coerces unknown, empty or retired tokens to
    // 'classic'. Its accepted set must stay in sync with the registry's
    // layout_variant / web_layout_variant / mobile_layout_variant option
    // lists: a variant added to the registry but missed by the resolver would
    // be rejected at dispatch and silently fall back to classic for that
    // vendor. This assertion ties the resolver's list to OPTION_SETS directly.
    for (const key of ['layout_variant', 'web_layout_variant', 'mobile_layout_variant']) {
      for (const v of OPTION_SETS[key]) {
        const surface = key === 'mobile_layout_variant' ? 'mobile' : 'web';
        expect(resolveLayoutVariant({ [key]: v }, surface)).toBe(v);
      }
    }
    // Unknown / empty / absent tokens coerce to the always-working default.
    expect(resolveLayoutVariant({ layout_variant: 'brand_new_widget' })).toBe('classic');
    expect(resolveLayoutVariant({ layout_variant: '' })).toBe('classic');
    expect(resolveLayoutVariant({})).toBe('classic');
  });
});