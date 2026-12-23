import { describe, expect, it } from 'vitest';
import { change, facultyRows, sourceRows, ticks, type Stats } from './analytics';

const totals = (n: number) => ({ visits: n, visitors: n, new: n, plans: n });
const stats = (over: Partial<Stats>) =>
  ({ days: 7, since: '2026-12-01', now: totals(30), before: totals(20), daily: [{ day: '2026-12-18', visits: 1, visitors: 1 }], ...over }) as Stats;

describe('analytics', () => {
  it('compares with the days before only when all of them were counted', () => {
    expect(change(stats({}), 'visits')).toBe(50);
    expect(change(stats({ since: '2026-12-11' }), 'visits')).toBe(50);
    expect(change(stats({ since: '2026-12-12' }), 'visits')).toBeNull();
    expect(change(stats({ before: totals(0) }), 'visits')).toBeNull();
  });

  it('names faculties and puts the largest first', () => {
    expect(facultyRows(stats({ faculties: { law: 1, chs: 5, other: 2 } })).map((r) => r.name)).toEqual(['Humanities and Sciences', 'Custom or no degree', 'Law']);
  });

  it('adds up the sources past the top seven', () => {
    const sources = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`site${i}`, 10 - i]));
    expect(sourceRows(stats({ sources })).at(-1)).toEqual({ name: 'Other sites', count: 6 });
  });

  it('uses whole-number grid lines that cover the largest value', () => {
    expect(ticks(0)).toEqual([0, 1]);
    expect(ticks(3)).toEqual([0, 1, 2, 3]);
    expect(ticks(81)).toEqual([0, 20, 40, 60, 80, 100]);
    for (const n of [7, 23, 99, 1200]) expect(ticks(n).at(-1)).toBeGreaterThanOrEqual(n);
  });
});
