import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';

/**
 * Kept in localStorage rather than IndexedDB so public/theme-init.js can read it before first paint.
 * Keep the key and the colours below in step with that script.
 */
export const THEME_KEY = 'plannerpromax:theme';
const THEME_COLOR = { light: '#fbfbf9', dark: '#0f0f11' };

const listeners = new Set<() => void>();
const darkQuery = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null);

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  } catch {
    return 'system';
  }
}

function apply(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'system' && !!darkQuery()?.matches);
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? THEME_COLOR.dark : THEME_COLOR.light);
}

export function setTheme(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    // private mode: still switch for this visit
  }
  // Cross-fade colours while switching, unless the user prefers less motion.
  const root = document.documentElement;
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('theme-switching');
    window.setTimeout(() => root.classList.remove('theme-switching'), 350);
  }
  apply(choice);
  listeners.forEach((l) => l());
}

// Apply the saved choice on load too, in case public/theme-init.js did not run.
if (typeof document !== 'undefined') {
  const choice = read();
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* still follow the device when storage is blocked */
  }
  apply(choice);
}

// Follow the device when the choice is System.
darkQuery()?.addEventListener('change', () => {
  if (read() === 'system') apply('system');
});

// Follow a change made in another tab, or by a restored backup.
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== THEME_KEY) return;
    apply(read());
    listeners.forEach((l) => l());
  });

export function useTheme(): ThemeChoice {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => 'system',
  );
}

export const THEME_OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];
