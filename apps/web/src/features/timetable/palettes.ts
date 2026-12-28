import { useSyncExternalStore } from 'react';

/**
 * Timetable colour themes. Each colour is mid-dark so the raised block (white text on the full colour) stays readable,
 * and the colours inside one theme are spread as far apart as the theme allows. The first six matter most: that is a usual semester.
 * palettes.test.ts measures both.
 */
export const PALETTES = {
  classic: { label: 'Classic', colours: ['#2b75c4', '#92091b', '#7f6a06', '#b6547c', '#035b2b', '#652f9c', '#104883', '#238367', '#a63a08', '#7d5bc6', '#793750', '#228014'] },
  ocean: { label: 'Ocean', colours: ['#1174cb', '#095242', '#643493', '#7b6c8e', '#2d816b', '#024694', '#48516f', '#775bc4', '#056786', '#3655ae'] },
  sunset: { label: 'Sunset', colours: ['#cd4132', '#664161', '#956e06', '#920d0f', '#b34198', '#800c70', '#5b4201', '#95687e', '#a5274e', '#785e39'] },
  forest: { label: 'Forest', colours: ['#547e62', '#632e03', '#0b5f0f', '#b55d23', '#285354', '#667104', '#72523a', '#007c7e', '#504f02', '#1b8343'] },
  berry: { label: 'Berry', colours: ['#a73ca7', '#3e6be1', '#985c52', '#60067c', '#8f1007', '#30416a', '#c53047', '#3836b2', '#8466a6', '#7e235b'] },
  slate: { label: 'Slate', colours: ['#4d4d79', '#787643', '#8d688f', '#035957', '#4d3f0c', '#357b88', '#7d4e3a', '#613240', '#436946', '#9d6759'] },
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
