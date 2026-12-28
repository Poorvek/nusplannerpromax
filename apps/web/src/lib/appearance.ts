import { useSyncExternalStore } from 'react';

export const backgrounds = ['Plain', 'Lagoon', 'Dusk', 'Apricot', 'Meadow', 'Iris'] as const;
export const edges = ['bottom', 'left', 'right', 'top'] as const;
export type Edge = typeof edges[number];

function preference<T extends string>(name: string, choices: readonly T[], fallback: T) {
  const key = 'plannerpromax:' + name;
  const listeners = new Set<() => void>();
  let temporary: T | undefined;
  function read() {
    if (temporary) return temporary;
    try {
      const value = localStorage.getItem(key);
      return choices.find((option) => option === value) ?? fallback;
    } catch {
      return fallback;
    }
  }
  function subscribe(fn: () => void) {
    listeners.add(fn);
    const sync = (e: StorageEvent) => { if (e.key === key || !e.key) fn(); };
    window.addEventListener('storage', sync);
    return () => {
      listeners.delete(fn);
      window.removeEventListener('storage', sync);
    };
  }
  return {
    useValue: () => useSyncExternalStore(subscribe, read, () => fallback),
    set(value: T) {
      try {
        localStorage.setItem(key, value);
        temporary = undefined;
      } catch {
        temporary = value;
      }
      listeners.forEach((fn) => fn());
    },
  };
}

export const wallpaper = preference('background', backgrounds, 'Plain');
export const position = preference('dock', edges, 'bottom');
export const desktopNav = preference('desktop-nav', ['sidebar', 'dock'] as const, 'sidebar');
export const dockMode = preference('dock-visibility', ['auto', 'always', 'hidden'] as const, 'auto');
export const dockLock = preference('dock-lock', ['locked', 'free'] as const, 'free');
