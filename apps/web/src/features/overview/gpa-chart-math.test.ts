import { describe, expect, it } from 'vitest';
import { areaPath, easeOutCubic, monotonePath, nearestIndex, niceDomain, ticks, visibleLabels } from './gpa-chart-math';

describe('niceDomain', () => {
  it('hugs the data and caps at 5', () => {
    expect(niceDomain([4.1, 4.6])).toEqual({ lo: 3.5, hi: 5 });
    expect(niceDomain([3.2, 3.4])).toEqual({ lo: 2.5, hi: 4 });
  });
  it('never drops below 0 and keeps at least one point of range', () => {
    const d = niceDomain([0.1, 0.2]);
    expect(d.lo).toBe(0);
    expect(d.hi - d.lo).toBeGreaterThanOrEqual(1);
    expect(niceDomain([5, 5]).hi).toBe(5);
  });
});

describe('ticks', () => {
  it('uses halves for short ranges and whole numbers for tall ones', () => {
    expect(ticks(3.5, 5)).toEqual([5, 4.5, 4, 3.5]);
    expect(ticks(1, 5)).toEqual([5, 4, 3, 2, 1]);
  });
});

describe('visibleLabels', () => {
  it('keeps everything when it fits', () => expect(visibleLabels(3, 6)).toEqual([0, 1, 2]));
  it('thins evenly and keeps the last', () => {
    const v = visibleLabels(8, 4);
    expect(v.length).toBeLessThanOrEqual(4);
    expect(v.at(-1)).toBe(7);
  });
});

describe('monotonePath', () => {
  it('starts at the first point, ends at the last, and is empty for no points', () => {
    expect(monotonePath([])).toBe('');
    const d = monotonePath([
      { x: 0, y: 10 },
      { x: 10, y: 0 },
      { x: 20, y: 5 },
    ]);
    expect(d.startsWith('M0.0,10.0')).toBe(true);
    expect(d.endsWith('20.0,5.0')).toBe(true);
  });
  it('does not overshoot a peak', () => {
    const d = monotonePath([
      { x: 0, y: 10 },
      { x: 10, y: 0 },
      { x: 20, y: 10 },
    ]);
    const ys = [...d.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(10);
  });
});

describe('areaPath', () => {
  it('closes to the baseline', () =>
    expect(
      areaPath(
        [
          { x: 0, y: 1 },
          { x: 5, y: 2 },
        ],
        9,
      ),
    ).toMatch(/L5\.0,9\.0 L0\.0,9\.0 Z$/));
});

describe('misc', () => {
  it('finds the nearest x', () => expect(nearestIndex([0, 10, 20], 14)).toBe(1));
  it('eases 0 to 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});
