import { describe, expect, it } from 'vitest';
import { PALETTES, parsePalette } from './palettes';

describe('timetable palettes', () => {
  it('falls back to Classic for missing or unknown values', () => {
    expect(parsePalette(null)).toBe('classic');
    expect(parsePalette('neon')).toBe('classic');
    expect(parsePalette('ocean')).toBe('ocean');
  });

  it('has enough distinct colours in every set', () => {
    for (const { colours } of Object.values(PALETTES)) {
      expect(colours.length).toBeGreaterThanOrEqual(8);
      expect(new Set(colours).size).toBe(colours.length);
    }
  });

  // Blocks show a tint of each colour, so near-identical tints would make two courses look the same.
  it('keeps the courses of a usual semester apart, in light and dark', () => {
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const oklab = (c: number[]) => {
      const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
    };
    const gap = (a: number[], b: number[]) => 100 * Math.hypot(...a.map((v, i) => v - b[i]!));
    // The --tint values and surfaces in timetable.css and styles.css.
    for (const [tint, surface] of [[0.36, '#ffffff'], [0.5, '#1c1c1f']] as const)
      for (const [name, { colours }] of Object.entries(PALETTES)) {
        const blocks = colours.slice(0, 6).map((c) => oklab(rgb(c).map((v, i) => v * tint + rgb(surface)[i]! * (1 - tint))));
        blocks.forEach((a, i) => {
          expect(gap(a, oklab(rgb(surface))), name).toBeGreaterThan(8);
          for (const b of blocks.slice(0, i)) expect(gap(a, b), name).toBeGreaterThan(4);
        });
      }
  });

  // The raised block puts white text on the full colour, so each needs at least 4.5:1 against white.
  it('keeps white text readable on every colour', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (const { colours } of Object.values(PALETTES)) for (const c of colours) expect(1.05 / (lum(c) + 0.05), c).toBeGreaterThanOrEqual(4.5);
  });
});
