import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EXTRAS_DEFAULTS, EXTRAS_KEY, parseExtras, setExtra, useExtras } from './extras';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('extras', () => {
  it('are on by default except the compact phone view, including when storage is empty or corrupt', () => {
    expect(parseExtras(null)).toEqual(EXTRAS_DEFAULTS);
    expect(parseExtras('{nope')).toEqual(EXTRAS_DEFAULTS);
    expect(Object.entries(EXTRAS_DEFAULTS).filter(([, on]) => !on)).toEqual([['compactPhone', false]]);
    expect(Object.keys(EXTRAS_DEFAULTS)).toContain('whackAMod');
  });

  it('keeps only valid saved booleans', () => {
    expect(parseExtras('{"cookedMeter":false,"homeHighlights":"no"}')).toEqual({ ...EXTRAS_DEFAULTS, cookedMeter: false });
  });

  it('updates every user of the hook and saves to localStorage', () => {
    const a = renderHook(() => useExtras());
    const b = renderHook(() => useExtras());
    act(() => setExtra('graduateOutcomes', false));
    expect(a.result.current[0].graduateOutcomes).toBe(false);
    expect(b.result.current[0].graduateOutcomes).toBe(false);
    expect(a.result.current[0].cookedMeter).toBe(true);
    expect(JSON.parse(localStorage.getItem(EXTRAS_KEY)!).graduateOutcomes).toBe(false);
  });

  it('follows changes made in another tab', () => {
    const a = renderHook(() => useExtras());
    act(() => {
      localStorage.setItem(EXTRAS_KEY, '{"whackAMod":false}');
      window.dispatchEvent(new StorageEvent('storage', { key: EXTRAS_KEY }));
    });
    expect(a.result.current[0].whackAMod).toBe(false);
  });
});
