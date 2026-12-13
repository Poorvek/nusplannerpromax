import { describe, expect, it } from 'vitest';
import { applyHit, applyMiss, lifeMs, multiplier, pickKind, spawnDelayMs } from './scoring';

describe('scoring', () => {
  it('multiplier rises every five in a row up to x4', () => {
    expect([0, 4, 5, 10, 15, 40].map(multiplier)).toEqual([1, 1, 2, 3, 4, 4]);
  });
  it('a normal hit is +1 and builds the combo', () => {
    expect(applyHit({ score: 0, combo: 0 }, 'normal')).toEqual({ score: 1, combo: 1, delta: 1 });
  });
  it('the fifth hit in a row is doubled', () => {
    expect(applyHit({ score: 4, combo: 4 }, 'normal')).toEqual({ score: 6, combo: 5, delta: 2 });
  });
  it('gold is +3 times the multiplier', () => {
    expect(applyHit({ score: 0, combo: 0 }, 'golden').delta).toBe(3);
    expect(applyHit({ score: 0, combo: 9 }, 'golden').delta).toBe(9);
  });
  it('a trap costs 2, breaks the combo and stops at 0', () => {
    expect(applyHit({ score: 10, combo: 7 }, 'trap')).toEqual({ score: 8, combo: 0, delta: -2 });
    expect(applyHit({ score: 1, combo: 3 }, 'trap')).toEqual({ score: 0, combo: 0, delta: -1 });
  });
  it('only a missed normal card breaks the combo', () => {
    expect(applyMiss({ score: 5, combo: 4 }, 'normal').combo).toBe(0);
    expect(applyMiss({ score: 5, combo: 4 }, 'trap').combo).toBe(4);
    expect(applyMiss({ score: 5, combo: 4 }, 'golden').combo).toBe(4);
  });
  it('cards last about a second and get quicker', () => {
    expect(lifeMs('normal', 0, 0.5)).toBe(1000);
    expect(lifeMs('normal', 1, 0.5)).toBeLessThan(lifeMs('normal', 0, 0.5));
    expect(spawnDelayMs(1, 0)).toBeLessThan(spawnDelayMs(0, 0));
  });
  it('picks kinds by chance and never gold without a gold card', () => {
    expect(pickKind(0.01, true)).toBe('golden');
    expect(pickKind(0.01, false)).toBe('trap');
    expect(pickKind(0.1, true)).toBe('trap');
    expect(pickKind(0.5, true)).toBe('normal');
  });
});
