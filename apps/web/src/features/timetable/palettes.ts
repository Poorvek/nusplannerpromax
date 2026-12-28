import { useSyncExternalStore } from 'react';

/**
 * Timetable colour themes. Each colour is mid-dark so the raised block (white text on the full colour) stays readable,
 * and the colours inside one theme are spread as far apart as the theme allows. The first six matter most: that is a usual semester.
 * palettes.test.ts measures both.
 */
export const PALETTES = {
  classic: { label: 'Classic', colours: ['#9749d6', '#0e861e', '#0000a8', '#940500', '#104872', '#ab6139', '#d70372', '#7604b6', '#1c53e7', '#1a4901', '#833269', '#5a6ca3'] },
  ocean: { label: 'Ocean', colours: ['#766786', '#0000a8', '#8829cb', '#067132', '#2c67fc', '#03397f', '#541081', '#0c78a4', '#2d37d2', '#9156c5'] },
  sunset: { label: 'Sunset', colours: ['#d0138a', '#7a710d', '#721405', '#8f6698', '#610372', '#cf3a21', '#4b4713', '#843167', '#b0062d', '#ab3fc2'] },
  forest: { label: 'Forest', colours: ['#66503f', '#017c1f', '#b45c03', '#267d80', '#274702', '#657917', '#1b5759', '#6b7359', '#356c38', '#7b5600'] },
  berry: { label: 'Berry', colours: ['#2c407f', '#df0913', '#9a00c3', '#a66259', '#7452f5', '#24009d', '#721310', '#c62d91', '#005bfc', '#750569'] },
  slate: { label: 'Slate', colours: ['#574f71', '#7c6f39', '#584109', '#045a4f', '#2e7b83', '#99657f', '#824e3f', '#465d3f', '#5e6d9b', '#67333a'] },
} as const satisfies Record<string, { label: string; colours: readonly string[] }>;

export type PaletteId = keyof typeof PALETTES;

/** Device-wide, like the light/dark theme. */
export const PALETTE_KEY = 'plannerpromax:timetable-palette';

export const parsePalette = (raw: string | null): PaletteId => (raw && raw in PALETTES ? (raw as PaletteId) : 'classic');

const listeners = new Set<() => void>();
let fallback: PaletteId | null = null;

function read(): PaletteId {
  try {
    return parsePalette(localStorage.getItem(PALETTE_KEY));
  } catch {
    return fallback ?? 'classic'; // private mode
  }
}

export function setPalette(id: PaletteId) {
  try {
    localStorage.setItem(PALETTE_KEY, id);
  } catch {
    fallback = id; // private mode: still switch for this visit
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === PALETTE_KEY && l();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePalette(): [PaletteId, typeof setPalette] {
  return [useSyncExternalStore(subscribe, read, () => 'classic' as PaletteId), setPalette];
}

/** The colours of the chosen theme. */
export function useTimetableColours(): readonly string[] {
  return PALETTES[usePalette()[0]].colours;
}
