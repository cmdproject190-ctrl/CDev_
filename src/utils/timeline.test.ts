import { describe, expect, it } from 'vitest';
import { fillTimeline, truncDate } from './timeline';

describe('timeline', () => {
  it('truncates like Postgres date_trunc (weeks start Monday)', () => {
    expect(truncDate('2026-12-15', 'week')).toBe('2026-12-14'); // Tue -> Mon
    expect(truncDate('2026-12-14', 'week')).toBe('2026-12-14');
    expect(truncDate('2026-12-20', 'week')).toBe('2026-12-14'); // Sun -> Mon
    expect(truncDate('2026-12-15', 'month')).toBe('2026-12-01');
    expect(truncDate('2026-12-15', 'day')).toBe('2026-12-15');
  });
  it('fills empty weeks with zero from the range start to this week', () => {
    const r = fillTimeline([
      { period: '2026-11-16', created: 6, resolved: 0 },
      { period: '2026-12-07', created: 21, resolved: 19 },
    ], 'week', '2026-11-10', '2026-12-15');
    expect(r.map((p) => p.period)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14']);
    expect(r[2]).toEqual({ period: '2026-11-23', created: 0, resolved: 0 });
    expect(r[4]).toEqual({ period: '2026-12-07', created: 21, resolved: 19 });
  });
  it('starts at the first data point when no range start is given', () => {
    const r = fillTimeline([{ period: '2026-10-01', created: 1 }], 'month', null, '2026-12-15');
    expect(r).toEqual([
      { period: '2026-10-01', created: 1 },
      { period: '2026-11-01', created: 0 },
      { period: '2026-12-01', created: 0 },
    ]);
  });
  it('puts off-boundary dates into their period and keeps points before the range start', () => {
    const r = fillTimeline([
      { period: '2026-11-04', created: 2 },
      { period: '2026-11-18', created: 1 },
      { period: '2026-11-20', created: 3 },
    ], 'week', '2026-11-16', '2026-11-25');
    expect(r).toEqual([
      { period: '2026-11-02', created: 2 },
      { period: '2026-11-09', created: 0 },
      { period: '2026-11-16', created: 4 },
      { period: '2026-11-23', created: 0 },
    ]);
  });
  it('keeps an empty timeline empty', () => {
    expect(fillTimeline([], 'week', '2026-11-01', '2026-12-15')).toEqual([]);
  });
});
