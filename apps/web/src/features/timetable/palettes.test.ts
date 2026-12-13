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

  // The raised block puts white text on the full colour, so each needs at least 4.5:1 against white.
  it('keeps white text readable on every colour', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (const { colours } of Object.values(PALETTES)) for (const c of colours) expect(1.05 / (lum(c) + 0.05), c).toBeGreaterThanOrEqual(4.5);
  });
});
