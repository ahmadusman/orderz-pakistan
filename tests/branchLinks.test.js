import { describe, it, expect } from 'vitest';
import {
  branchLinksOf, branchPickerActive, resolveBranchUrl, withBranchBypass,
  BRANCH_BYPASS_PARAM,
} from '../src/lib/branchLinks';

describe('linked branches', () => {
  it('treats the picker as off until at least one link exists', () => {
    expect(branchPickerActive({})).toBe(false);
    expect(branchPickerActive({ branch_links: [] })).toBe(false);
    expect(branchPickerActive({ branch_links: [{ label: 'A', url: '' }] })).toBe(false);
  });

  it('defaults the picker ON and honours an explicit opt-out', () => {
    const links = [{ label: 'Gulberg', url: 'https://x.test/WebMenu?slug=gulberg' }];
    expect(branchPickerActive({ branch_links: links })).toBe(true);
    expect(branchPickerActive({ branch_links: links, branch_selector_enabled: false })).toBe(false);
  });

  it('drops blank rows so a half-typed link never renders a dead card', () => {
    expect(branchLinksOf({ branch_links: [{ label: 'A', url: 'a' }, { label: 'B', url: '   ' }, {}] }))
      .toEqual([{ label: 'A', url: 'a' }]);
    expect(branchLinksOf({})).toEqual([]);
  });

  it('resolves full URLs, paths and bare slugs', () => {
    expect(resolveBranchUrl('https://other.test/WebMenu?slug=clifton'))
      .toBe('https://other.test/WebMenu?slug=clifton');
    expect(resolveBranchUrl('/WebMenu?slug=clifton')).toBe('/WebMenu?slug=clifton');
    expect(resolveBranchUrl('clifton')).toBe('/WebMenu?slug=clifton');
    expect(resolveBranchUrl('clifton.test')).toBe('https://clifton.test');
    expect(resolveBranchUrl('')).toBe('');
  });

  it('appends the skip flag without breaking an existing query string', () => {
    expect(withBranchBypass('/WebMenu?slug=clifton')).toBe('/WebMenu?slug=clifton&b=1');
    expect(withBranchBypass('https://other.test/menu')).toBe('https://other.test/menu?b=1');
    expect(BRANCH_BYPASS_PARAM).toBe('b');
  });
});