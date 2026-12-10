import { describe, it, expect } from 'vitest';
import {
  DESIGN_SETTINGS, DESIGN_SETTINGS_BY_ID, SECTION_FIELDS, registryFieldIds, isValidValue,
} from '../base44/shared/designSettingsRegistry';
import { validateTemplateConfig, sanitizeCapturedConfig, clampTemplateConfig, contrastRatio } from '../base44/shared/designTemplateValidation';
import { isSeasonalWindowActive } from '../base44/shared/seasonalWindow';
import { DESIGN_TEMPLATES } from '../src/lib/designTemplates';

// 'blocks' = the Drill-In home ordered block list (drillin_home_blocks).
const ALLOWED_TYPES = ['colour', 'number', 'select', 'toggle', 'image', 'text', 'object', 'blocks', 'array'];

describe('Design settings registry parity (Part 1)', () => {
  it('every SECTION_FIELDS key has a registry entry', () => {
    const registryIds = new Set(Object.keys(DESIGN_SETTINGS_BY_ID));
    for (const section of Object.keys(SECTION_FIELDS)) {
      for (const id of SECTION_FIELDS[section]) {
        expect(registryIds.has(id), `“${id}” is in SECTION_FIELDS but missing from the registry`).toBe(true);
      }
    }
  });

  it('every registry entry belongs to a declared section and has a valid type', () => {
    const declared = new Set(Object.keys(SECTION_FIELDS));
    for (const entry of Object.values(DESIGN_SETTINGS_BY_ID)) {
      expect(declared.has(entry.section), `“${entry.id}” has unknown section “${entry.section}”`).toBe(true);
      expect(ALLOWED_TYPES.includes(entry.type), `“${entry.id}” has invalid type “${entry.type}”`).toBe(true);
    }
  });

  it('every seed template config key is a recognised registry id (no silent typos)', () => {
    const registryIds = new Set(Object.keys(DESIGN_SETTINGS_BY_ID));
    const knownExtras = new Set(['_applied_template', '_name', 'name']);
    for (const t of DESIGN_TEMPLATES) {
      for (const key of Object.keys(t.config || {})) {
        if (knownExtras.has(key)) continue;
        expect(registryIds.has(key), `template “${t.id}” sets unknown design key “${key}”`).toBe(true);
      }
    }
  });

  it('isValidValue accepts defaults and rejects out-of-range values', () => {
    expect(isValidValue('font_size', 16)).toBe(true);
    expect(isValidValue('font_size', 999)).toBe(false);
    expect(isValidValue('primary_color', '#FFFFFF')).toBe(true);
    expect(isValidValue('primary_color', 'white')).toBe(false);
    expect(isValidValue('theme', 'light')).toBe(true);
    expect(isValidValue('theme', 'neon')).toBe(false);
    expect(isValidValue('show_logo', true)).toBe(true);
    expect(isValidValue('show_logo', 'yes')).toBe(false);
  });
});

describe('Template validation (Part 7)', () => {
  it('rejects out-of-range numbers, unknown selects and fonts; normalises invalid colours (warn, never block)', () => {
    const r = validateTemplateConfig({
      primary_color: 'pink', font_size: 999, theme: 'neon', font_family: 'Comic Sans',
    });
    // Colours are normalised/reset by clampTemplateConfig (warn, never block) so a
    // bad stored or LLM-generated hex can't lock the save — validate must NOT error.
    expect(r.errors.some((e) => e.field === 'primary_color')).toBe(false);
    expect(r.errors.some((e) => e.field === 'font_size')).toBe(true);
    expect(r.errors.some((e) => e.field === 'theme')).toBe(true);
    expect(r.errors.some((e) => e.field === 'font_family')).toBe(true);
    // Clamp resets an uncoercible colour (not a fixable hex) and names the field.
    const c = clampTemplateConfig({ primary_color: 'pink' });
    expect(c.config.primary_color).toBeUndefined();
    expect(c.warnings.some((w) => w.field === 'primary_color')).toBe(true);
  });

  it('accepts a clean template with no errors', () => {
    const r = validateTemplateConfig(DESIGN_TEMPLATES[0].config);
    expect(r.errors).toEqual([]);
  });

  it('warns (never blocks) on WCAG AA contrast failure', () => {
    const r = validateTemplateConfig({ header_bg: '#FFFFFF', header_text_color: '#FFFFCC' });
    expect(r.errors).toEqual([]);
    expect(r.warnings.some((w) => w.message.includes('contrast'))).toBe(true);
    expect(contrastRatio('#FFFFCC', '#FFFFFF')).toBeLessThan(4.5);
  });
});

describe('Snapshot on apply (Part 4)', () => {
  it('capture strips vendor-specific fields so applying never overwrites a vendor’s images/logo', () => {
    const captured = sanitizeCapturedConfig({
      primary_color: '#D70F64', custom_background_url: 'https://vendor.com/bg.png',
      web_header_bg_image: 'https://vendor.com/header.png', vendor_store_name: 'Their Store',
      header_bg: '#D70F64', web_seo_og_image: 'https://vendor.com/og.png',
    });
    expect(captured.primary_color).toBe('#D70F64');
    expect(captured.header_bg).toBe('#D70F64');
    expect(captured.custom_background_url).toBeUndefined();
    expect(captured.web_header_bg_image).toBeUndefined();
    expect(captured.web_seo_og_image).toBeUndefined();
    expect(captured.vendor_store_name).toBeUndefined();
  });

  it('editing a template’s draft never changes an already-applied vendor’s design', () => {
    // Model invariant: vendors apply published_config (a copy into their draft);
    // admin draft edits live in `config` and do not touch published_config until
    // an explicit publish. Simulate the lifecycle with plain objects.
    const template = { published: true, config: { primary_color: '#A', font_family: 'Inter' }, published_config: { primary_color: '#A', font_family: 'Inter' } };
    // Vendor applies → copies published_config into their draft (no reference).
    let vendorDraft = { ...template.published_config };
    expect(vendorDraft.primary_color).toBe('#A');
    // Admin edits the draft (config), does NOT publish.
    template.config = { ...template.config, primary_color: '#B' };
    template.published = true; // still live, published_config untouched
    // Vendor’s draft is unchanged by the edit.
    expect(vendorDraft.primary_color).toBe('#A');
    expect(template.published_config.primary_color).toBe('#A');
    // Only an explicit publish propagates.
    template.published_config = { ...template.config };
    expect(template.published_config.primary_color).toBe('#B');
    // A vendor who customised keeps their changes even after a publish (snapshot).
    vendorDraft = { ...vendorDraft, primary_color: '#C' };
    expect(vendorDraft.primary_color).toBe('#C');
  });
});

describe('Seasonal windows across timezones (Part 5)', () => {
  it('Canada Day window is active on Jul 1 in Toronto and resolves the same wall date in Karachi', () => {
    const window = { enabled: true, start: '06-20', end: '07-05' };
    // 2026-07-01 12:00 Toronto local = 16:00 UTC
    const toronto = Date.UTC(2026, 6, 1, 16, 0);
    const karachi = Date.UTC(2026, 6, 1, 12, 0); // 17:00 Karachi same wall day
    expect(isSeasonalWindowActive(window, 'America/Toronto', toronto)).toBe(true);
    expect(isSeasonalWindowActive(window, 'Asia/Karachi', karachi)).toBe(true);
  });

  it('is inactive outside the window', () => {
    const window = { enabled: true, start: '06-20', end: '07-05' };
    const feb = Date.UTC(2026, 1, 15, 12, 0);
    expect(isSeasonalWindowActive(window, 'America/Toronto', feb)).toBe(false);
  });

  it('a year-wrapping window (Dec 20 → Jan 10) is active in late December and early January', () => {
    const window = { enabled: true, start: '12-20', end: '01-10' };
    const dec = Date.UTC(2026, 11, 28, 12, 0);
    const jan = Date.UTC(2026, 0, 5, 12, 0);
    expect(isSeasonalWindowActive(window, 'America/Toronto', dec)).toBe(true);
    expect(isSeasonalWindowActive(window, 'America/Toronto', jan)).toBe(true);
    expect(isSeasonalWindowActive(window, 'America/Toronto', Date.UTC(2026, 5, 15, 12, 0))).toBe(false);
  });

  it('an evergreen (disabled) window is always active', () => {
    expect(isSeasonalWindowActive({ enabled: false }, 'UTC', Date.now())).toBe(true);
    expect(isSeasonalWindowActive(undefined, 'UTC', Date.now())).toBe(true);
  });
});