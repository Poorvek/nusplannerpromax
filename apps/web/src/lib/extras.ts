import { useSyncExternalStore } from 'react';

export interface Extras {
  cookedMeter: boolean;
  graduateOutcomes: boolean;
  homeHighlights: boolean;
  /** Mini game on Home. Not built yet; the game reads this flag. */
  whackAMod: boolean;
  /** Decorations and greetings around Singapore holidays. */
  festiveTouches: boolean;
  /** Phones: Home shows one day at a time instead of the whole timetable. */
  compactPhone: boolean;
}

/** Device-wide, not per plan. localStorage, so other tabs follow through the storage event. */
export const EXTRAS_KEY = 'plannerpromax:extras';
export const EXTRAS_DEFAULTS: Extras = { cookedMeter: true, graduateOutcomes: true, homeHighlights: true, whackAMod: true, festiveTouches: true, compactPhone: false };

/** Anything missing or not a boolean falls back to its default. */
export function parseExtras(raw: string | null): Extras {
  let data: Record<string, unknown> = {};
  try {
    const v: unknown = raw ? JSON.parse(raw) : {};
    if (v && typeof v === 'object') data = v as Record<string, unknown>;
  } catch {
    /* corrupt value: use defaults */
  }
  const out = { ...EXTRAS_DEFAULTS };
  for (const k of Object.keys(out) as (keyof Extras)[]) if (typeof data[k] === 'boolean') out[k] = data[k];
  return out;
}

const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Extras } | null = null;

function read(): Extras {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(EXTRAS_KEY);
  } catch {
    /* private mode */
  }
  if (!cache || cache.raw !== raw) cache = { raw, value: parseExtras(raw) };
  return cache.value;
}

export function setExtra(key: keyof Extras, on: boolean) {
  const next = { ...read(), [key]: on };
  try {
    localStorage.setItem(EXTRAS_KEY, JSON.stringify(next));
  } catch {
    // private mode: still switch for this visit
    cache = { raw: null, value: next };
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === EXTRAS_KEY && l();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

export function useExtras(): [Extras, typeof setExtra] {
  return [useSyncExternalStore(subscribe, read, () => EXTRAS_DEFAULTS), setExtra];
}
