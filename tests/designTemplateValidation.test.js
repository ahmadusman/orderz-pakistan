import { describe, it, expect } from 'vitest';
import { validateTemplateConfig } from '../base44/shared/designTemplateValidation';
import { DESIGN_TEMPLATES } from '../src/lib/designTemplates';
import { THEME_PRESETS } from '../base44/shared/themePresets';

// Guards against the silent-drop class of drift. The `seed` and `seed_presets`
// actions skip any record whose config fails validateTemplateConfig, so an
// out-of-range select value (or any other registry violation) would quietly
// disappear from the preset/template set at seed time with no signal. This
// suite makes that same validation a build-time assertion: a future addition
// carrying an out-of-range value fails the build here instead of vanishing.
//
// The registry is the single source of truth for option sets, so this catches
// exactly the failure that hid Classic + Desi (layout_item_card_style:
// 'image_right' was not in the registry's option list).

describe('Every bundled theme preset validates against the registry', () => {
  for (const p of THEME_PRESETS) {
    it(`preset “${p.name}” (${p.legacy_id}) has no validation errors`, () => {
      const { errors } = validateTemplateConfig(p.config || {});
      const detail = errors.map((e) => `${e.field}: ${e.message}`).join('; ');
      expect(errors, detail).toEqual([]);
    });
  }

  it('covers all ten bundled presets (no preset silently dropped)', () => {
    // Classic is the regression baseline — a vendor who applied another preset
    // must be able to return to today's design, so it must validate and seed.
    expect(THEME_PRESETS.map((p) => p.legacy_id).sort()).toEqual(
      ['preset-bold', 'preset-classic', 'preset-dark', 'preset-desi', 'preset-minimal', 'preset-photo-first', 'preset-quick-serve', 'preset-single-column', 'preset-split-view', 'preset-text-menu'],
    );
  });
});

describe('Every gallery template validates against the registry', () => {
  for (const t of DESIGN_TEMPLATES) {
    it(`template “${t.id}” (${t.name}) has no validation errors`, () => {
      const { errors } = validateTemplateConfig(t.config || {});
      const detail = errors.map((e) => `${e.field}: ${e.message}`).join('; ');
      expect(errors, detail).toEqual([]);
    });
  }

  it('covers all 66 gallery templates', () => {
    expect(DESIGN_TEMPLATES.length).toBe(66);
  });
});