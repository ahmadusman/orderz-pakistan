import { describe, it, expect } from 'vitest';
import { THEME_PRESETS } from '../base44/shared/themePresets';
import { DESIGN_SETTINGS_BY_ID } from '../base44/shared/designSettingsRegistry';
import { validateTemplateConfig } from '../base44/shared/designTemplateValidation';
import { resolveLayoutConfig } from '../src/lib/layoutResolver';
import { mapDesignToTheme } from '../src/lib/themeBridge';

// Regression suite for the bundled theme presets. The admin "seed" path
// validates each preset config before creating a DesignTemplate record — a
// preset that fails there silently never appears in the gallery. These tests
// catch the same faults at build time:
//   - a config key that is not a registry id (silently dropped on vendor save)
//   - an invalid option value (validation errors; seed skips the preset)
//   - a layout token that the resolver/bridge pipeline fails to carry through
//     to the theme the menus actually render from.

describe('Bundled theme presets', () => {
  it('every preset config key is a recognised registry id', () => {
    const registryIds = new Set(Object.keys(DESIGN_SETTINGS_BY_ID));
    for (const p of THEME_PRESETS) {
      for (const key of Object.keys(p.config || {})) {
        expect(registryIds.has(key), `preset “${p.legacy_id}” sets unknown design key “${key}”`).toBe(true);
      }
    }
  });

  it('every preset config passes template validation with no errors', () => {
    for (const p of THEME_PRESETS) {
      const { errors } = validateTemplateConfig(p.config);
      expect(errors, `preset “${p.legacy_id}” has validation errors: ${JSON.stringify(errors)}`).toEqual([]);
    }
  });

  it('every preset has the seed-record metadata the gallery needs', () => {
    const categories = new Set(['popular', 'regional', 'seasonal', 'business', 'general', 'islamic', 'pakistan', 'canada', 'family', 'palettes']);
    for (const p of THEME_PRESETS) {
      expect(p.legacy_id, 'preset needs a legacy_id (seed dedupes on it)').toBeTruthy();
      expect(p.name, `preset “${p.legacy_id}” needs a name`).toBeTruthy();
      expect(categories.has(p.category), `preset “${p.legacy_id}” has category “${p.category}” outside the DesignTemplate enum`).toBe(true);
      expect(Array.isArray(p.preview_colors) && p.preview_colors.length > 0, `preset “${p.legacy_id}” needs preview colors`).toBe(true);
    }
  });

  it('each preset resolves through the layout pipeline to its own layout tokens', () => {
    for (const p of THEME_PRESETS) {
      const resolved = resolveLayoutConfig({ ...p.config });
      const theme = mapDesignToTheme(resolved);
      expect(theme.category_style, `preset “${p.legacy_id}” category style did not survive resolution`).toBe(
        p.config.layout_category_style === 'list_rows' ? 'list_rows'
          : p.config.layout_category_style === 'text_tabs' ? 'text_tabs'
          : p.config.layout_category_style === 'grid_cards' ? 'grid_cards'
          : p.config.layout_category_style === 'sidebar_list' ? 'sidebar_list'
          : 'circle_thumbs',
      );
      expect(theme.item_card_style, `preset “${p.legacy_id}” item card style did not survive resolution`).toBe(
        ['image_top', 'text_compact', 'large_photo'].includes(p.config.layout_item_card_style) ? p.config.layout_item_card_style : 'image_right',
      );
    }
  });

  it('Quick Serve resolves to the QSR list-menu render settings on both surfaces', () => {
    const qs = THEME_PRESETS.find((p) => p.legacy_id === 'preset-quick-serve');
    expect(qs, 'preset-quick-serve must stay in the bundle').toBeTruthy();
    const resolved = resolveLayoutConfig({ ...qs.config });
    // Web surface
    expect(resolved.category_style).toBe('list_rows');
    expect(resolved.header_bg).toBe('#FFC72C'); // solid_band → brand-coloured band
    expect(resolved.card_shadow).toBe(false); // flat cards
    // Mobile surface
    expect(resolved.menu_layout).toBe('list');
    expect(resolved.menu_columns).toBe(1);
    const theme = mapDesignToTheme(resolved);
    expect(theme.category_style).toBe('list_rows');
    expect(theme.hero_style).toBe('solid_band');
  });
});