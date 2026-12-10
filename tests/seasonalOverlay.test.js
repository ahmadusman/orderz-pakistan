import { describe, it, expect } from 'vitest';
import { validateOverlayConfig, resolveOverlay } from '../base44/shared/seasonalOverlay';
import { clampTemplateConfig } from '../base44/shared/designTemplateValidation';

describe('Overlay validation', () => {
  it('rejects unknown keys on an overlay', () => {
    const r = validateOverlayConfig({ primary_color: '#FF0000', font_family: 'Inter' });
    expect(r.errors.some((e) => e.field === 'font_family')).toBe(true);
  });

  it('accepts a clean overlay', () => {
    const r = validateOverlayConfig({ primary_color: '#FF0000', accent_color: '#00FF00', flourish: 'snowflakes', banner_line: 'Hi' });
    expect(r.errors).toEqual([]);
  });

  it('rejects bad colour and flourish', () => {
    const r = validateOverlayConfig({ primary_color: 'red', flourish: 'bogus' });
    expect(r.errors.some((e) => e.field === 'primary_color')).toBe(true);
    expect(r.errors.some((e) => e.field === 'flourish')).toBe(true);
  });
});

describe('Overlay resolution', () => {
  const base = { primary_color: '#111111', accent_color: '#222222', font_size: 16, card_border_radius: 12 };

  it('returns base unchanged when nothing is in season', () => {
    const out = resolveOverlay(
      base,
      [{ template_type: 'overlay', published: true, sort_order: 0, seasonal_window: { enabled: true, start: '12-01', end: '12-31' }, name: 'Xmas', config: { primary_color: '#FF0000' } }],
      'UTC',
      Date.UTC(2026, 5, 1),
    );
    expect(out.design.primary_color).toBe('#111111');
    expect(out.overlay).toBeNull();
  });

  it('overrides only accent/primary + adds flourish/banner in season (never layout/fonts/radius)', () => {
    const out = resolveOverlay(
      base,
      [{ template_type: 'overlay', published: true, sort_order: 0, seasonal_window: { enabled: true, start: '12-01', end: '12-31' }, name: 'Xmas', config: { primary_color: '#FF0000', accent_color: '#00FF00', flourish: 'snowflakes', banner_line: "Season's greetings" } }],
      'UTC',
      Date.UTC(2026, 11, 15),
    );
    expect(out.design.primary_color).toBe('#FF0000');
    expect(out.design.accent_color).toBe('#00FF00');
    expect(out.design.font_size).toBe(16);
    expect(out.design.card_border_radius).toBe(12);
    expect(out.design.overlay_flourish).toBe('snowflakes');
    expect(out.design.overlay_banner_line).toBe("Season's greetings");
    expect(out.overlay.name).toBe('Xmas');
  });

  it('ignores non-overlay and unpublished templates', () => {
    const out = resolveOverlay(
      base,
      [
        { template_type: 'theme', published: true, sort_order: 0, config: { primary_color: '#FF0000' } },
        { template_type: 'overlay', published: false, sort_order: 0, seasonal_window: { enabled: false }, config: { primary_color: '#FF0000' } },
      ],
      'UTC',
      Date.now(),
    );
    expect(out.overlay).toBeNull();
    expect(out.design.primary_color).toBe('#111111');
  });

  it('first in-season overlay by sort_order wins', () => {
    const out = resolveOverlay(
      base,
      [
        { template_type: 'overlay', published: true, sort_order: 5, seasonal_window: { enabled: false }, name: 'B', config: { primary_color: '#BBBBBB' } },
        { template_type: 'overlay', published: true, sort_order: 1, seasonal_window: { enabled: false }, name: 'A', config: { primary_color: '#AAAAAA' } },
      ],
      'UTC',
      Date.now(),
    );
    expect(out.overlay.name).toBe('A');
    expect(out.design.primary_color).toBe('#AAAAAA');
  });
});

describe('Token clamps + background nudge', () => {
  it('clamps radius (0-28), base_size (14-18) and hero_overlay (0-70)', () => {
    const { config, warnings } = clampTemplateConfig({ card_border_radius: 40, font_size: 22, hero_overlay_opacity: 90 });
    expect(config.card_border_radius).toBe(28);
    expect(config.font_size).toBe(18);
    expect(config.hero_overlay_opacity).toBe(70);
    expect(warnings.length).toBe(3);
  });

  it('leaves in-range values untouched', () => {
    const { config, warnings } = clampTemplateConfig({ card_border_radius: 12, font_size: 16, hero_overlay_opacity: 20 });
    expect(config.card_border_radius).toBe(12);
    expect(config.font_size).toBe(16);
    expect(warnings.length).toBe(0);
  });

  it('nudges near-identical page/card backgrounds apart and explains why', () => {
    const { config, warnings } = clampTemplateConfig({ background_color: '#FFFFFF', card_bg_color: '#FFFFFF' });
    expect(config.card_bg_color).not.toBe('#FFFFFF');
    expect(warnings.some((w) => /luminance/.test(w.message))).toBe(true);
  });

  it('does not nudge when backgrounds already differ', () => {
    const { config, warnings } = clampTemplateConfig({ background_color: '#F0FDF4', card_bg_color: '#111111' });
    expect(config.card_bg_color).toBe('#111111');
    expect(warnings.some((w) => /luminance/.test(w.message))).toBe(false);
  });
});