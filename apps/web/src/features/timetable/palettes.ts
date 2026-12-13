import { useSyncExternalStore } from 'react';

/**
 * Timetable colour themes. Each colour is mid-dark so the raised block (white text on the full colour) stays readable,
 * and the colours inside one theme differ enough in hue or lightness to tell courses apart.
 */
export const PALETTES = {
  classic: { label: 'Classic', colours: ['#c2410c', '#2563eb', '#047857', '#9333ea', '#dc2626', '#0369a1', '#a16207', '#db2777', '#0f766e', '#4f46e5', '#4d7c0f', '#be123c'] },
  ocean: { label: 'Ocean', colours: ['#0369a1', '#0f766e', '#4338ca', '#0e7490', '#1d4ed8', '#047857', '#6d28d9', '#155e75', '#2563eb', '#115e59'] },
  sunset: { label: 'Sunset', colours: ['#c2410c', '#be123c', '#b45309', '#9d174d', '#dc2626', '#a16207', '#c026d3', '#9a3412', '#e11d48', '#7c2d12'] },
  forest: { label: 'Forest', colours: ['#15803d', '#4d7c0f', '#a16207', '#0f766e', '#166534', '#854d0e', '#3f6212', '#047857', '#78350f', '#065f46'] },
  berry: { label: 'Berry', colours: ['#7e22ce', '#be185d', '#4338ca', '#a21caf', '#9f1239', '#6d28d9', '#db2777', '#5b21b6', '#c026d3', '#831843'] },
  slate: { label: 'Slate', colours: ['#334155', '#57534e', '#1e40af', '#52525b', '#0f766e', '#44403c', '#475569', '#9a3412', '#3f3f46', '#374151'] },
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
