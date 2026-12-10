import { describe, it, expect } from 'vitest';
import { resolveLayoutVariant, usesLayoutVariant } from '../src/lib/layoutResolver';

// Surface-specific layout resolution. A vendor must be able to run Drill-In on
// mobile and Classic on web deliberately, and every vendor with only
// layout_variant set must see exactly what they see today. WebMenu and
// CustomerMenu gate their layout branches on resolveLayoutVariant, so the
// ordering rules tested here are the contract both renderers rely on.

describe('resolveLayoutVariant (override → shared → default)', () => {
  it('inherits the shared variant when no override is set (existing vendors unaffected)', () => {
    expect(resolveLayoutVariant({ layout_variant: 'drillin' }, 'web')).toBe('drillin');
    expect(resolveLayoutVariant({ layout_variant: 'drillin' }, 'mobile')).toBe('drillin');
    expect(resolveLayoutVariant({ layout_variant: 'foodgo' }, 'web')).toBe('foodgo');
    expect(resolveLayoutVariant({ layout_variant: 'foodgo' }, 'mobile')).toBe('foodgo');
  });

  it('falls back to classic when nothing is set', () => {
    expect(resolveLayoutVariant({}, 'web')).toBe('classic');
    expect(resolveLayoutVariant({}, 'mobile')).toBe('classic');
  });

  it('an explicit classic override opts that surface out of the shared variant', () => {
    // The headline case: Drill-In on mobile, Classic on web.
    const cfg = { layout_variant: 'drillin', web_layout_variant: 'classic' };
    expect(resolveLayoutVariant(cfg, 'web')).toBe('classic');
    expect(resolveLayoutVariant(cfg, 'mobile')).toBe('drillin');
  });

  it('a mobile-only override leaves the web surface on the shared value', () => {
    const cfg = { layout_variant: 'classic', mobile_layout_variant: 'foodgo' };
    expect(resolveLayoutVariant(cfg, 'mobile')).toBe('foodgo');
    expect(resolveLayoutVariant(cfg, 'web')).toBe('classic');
  });

  it('an explicit web override replaces the shared variant on web only', () => {
    const cfg = { layout_variant: 'classic', web_layout_variant: 'drillin' };
    expect(resolveLayoutVariant(cfg, 'web')).toBe('drillin');
    expect(resolveLayoutVariant(cfg, 'mobile')).toBe('classic');
  });

  it('each surface ignores the other surface\'s override', () => {
    const cfg = { layout_variant: 'classic', web_layout_variant: 'foodgo', mobile_layout_variant: 'drillin' };
    expect(resolveLayoutVariant(cfg, 'web')).toBe('foodgo');
    expect(resolveLayoutVariant(cfg, 'mobile')).toBe('drillin');
  });
});

describe('usesLayoutVariant (studio editor gating)', () => {
  it('is true when either surface resolves to the variant', () => {
    expect(usesLayoutVariant({ mobile_layout_variant: 'drillin' }, 'drillin')).toBe(true);
    expect(usesLayoutVariant({ web_layout_variant: 'foodgo' }, 'foodgo')).toBe(true);
    expect(usesLayoutVariant({ layout_variant: 'drillin' }, 'drillin')).toBe(true);
    expect(usesLayoutVariant({ web_layout_variant: 'classic', layout_variant: 'foodgo' }, 'foodgo')).toBe(true);
  });

  it('is false when neither surface uses the variant', () => {
    expect(usesLayoutVariant({ layout_variant: 'classic' }, 'drillin')).toBe(false);
    expect(usesLayoutVariant({}, 'foodgo')).toBe(false);
    expect(usesLayoutVariant({ web_layout_variant: 'drillin' }, 'foodgo')).toBe(false);
  });
});