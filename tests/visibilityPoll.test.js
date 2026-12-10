import { describe, it, expect, afterEach } from 'vitest';
import { visibilityPollOptions, VISIBILITY_HIDDEN_INTERVAL } from '@/hooks/useVisibilityPoll';

// The vitest environment is `node`, so there is no global `document`. The
// visibilityPollOptions helper guards with `typeof document !== 'undefined'` and
// otherwise falls back to the hidden interval. These tests stub `document` on
// globalThis to exercise both states, then confirm the SSR/no-DOM fallback.

function setVisibility(state) {
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { visibilityState: state },
  });
}
function clearDocument() {
  // @ts-ignore - allow delete of possibly-undefined global
  delete globalThis.document;
}

afterEach(clearDocument);

describe('visibilityPollOptions', () => {
  it('uses the visible interval when the tab is visible', () => {
    setVisibility('visible');
    expect(visibilityPollOptions(30000).refetchInterval()).toBe(30000);
  });

  it('backs off to 5 minutes when the tab is hidden', () => {
    setVisibility('hidden');
    const opts = visibilityPollOptions(30000);
    expect(opts.refetchInterval()).toBe(VISIBILITY_HIDDEN_INTERVAL);
    expect(VISIBILITY_HIDDEN_INTERVAL).toBe(5 * 60 * 1000);
  });

  it('keeps polling in the background (refetchIntervalInBackground on)', () => {
    setVisibility('visible');
    expect(visibilityPollOptions(30000).refetchIntervalInBackground).toBe(true);
  });

  it('refetches immediately on focus', () => {
    setVisibility('visible');
    expect(visibilityPollOptions(30000).refetchOnWindowFocus).toBe(true);
  });

  it('allows a custom hidden interval', () => {
    setVisibility('hidden');
    expect(visibilityPollOptions(15000, 120000).refetchInterval()).toBe(120000);
    setVisibility('visible');
    expect(visibilityPollOptions(15000, 120000).refetchInterval()).toBe(15000);
  });

  it('falls back to the hidden interval when document is undefined (SSR / no DOM)', () => {
    clearDocument();
    expect(visibilityPollOptions(30000).refetchInterval()).toBe(VISIBILITY_HIDDEN_INTERVAL);
  });
});