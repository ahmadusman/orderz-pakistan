import { describe, it, expect } from 'vitest';
import { staleOpenSessions } from '../base44/shared/posTillSession.ts';

// The POS till never logs out, so its session can stay open across business
// days. staleOpenSessions picks exactly the sessions from a PREVIOUS business
// day — the ones the till bridge auto-closes (carrying expected cash forward)
// before opening a fresh session for today.
describe('staleOpenSessions (POS till rollover)', () => {
  const todayStart = Date.UTC(2026, 9, 2, 8, 0, 0); // 2026-10-02 04:00 EDT

  it('flags sessions opened on a previous business day', () => {
    const open = [
      { id: 'a', business_day_start: '2026-09-30T08:00:00.000Z', opened_at: '2026-09-30T19:02:42.830Z' },
      { id: 'b', business_day_start: '2026-10-01T08:00:00.000Z', opened_at: '2026-10-01T15:00:00.000Z' },
    ];
    const stale = staleOpenSessions(open, todayStart);
    expect(stale.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('keeps today\'s session open', () => {
    const open = [
      { id: 'c', business_day_start: '2026-10-02T08:00:00.000Z', opened_at: '2026-10-02T14:00:00.000Z' },
    ];
    expect(staleOpenSessions(open, todayStart)).toEqual([]);
  });

  it('falls back to opened_at when business_day_start is missing', () => {
    const open = [
      { id: 'd', opened_at: '2026-09-29T12:00:00.000Z' },
      { id: 'e', opened_at: '2026-10-02T14:00:00.000Z' },
    ];
    const stale = staleOpenSessions(open, todayStart);
    expect(stale.map((s) => s.id)).toEqual(['d']);
  });

  it('handles missing timestamps and empty input safely', () => {
    expect(staleOpenSessions([], todayStart)).toEqual([]);
    expect(staleOpenSessions([{}], todayStart)).toEqual([]);
  });
});