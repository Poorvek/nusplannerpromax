import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// Registered when this module is first imported (main.tsx imports it). Chromium fires the event once, early,
// so anything that fired before the import is missed.
let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
}

export type InstallKind = 'prompt' | 'ios' | 'mac-safari' | null;

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** How this browser can install the app, or null if it cannot (or already has). */
export function installKind(): InstallKind {
  if (isStandalone()) return null;
  if (deferred) return 'prompt';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) return 'ios';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)) return 'mac-safari';
  return null;
}

export const INSTALL_STEP: Record<'ios' | 'mac-safari', string> = {
  ios: 'Tap Share, then Add to Home Screen.',
  'mac-safari': 'In Safari, choose File, then Add to Dock.',
};

/** One line for a browser that offers no install button, for the device in hand only. */
export function installHint(ua = navigator.userAgent): string {
  const chromium = /Chrome\//.test(ua) && !/SamsungBrowser|OPR\//.test(ua);
  if (/Android/.test(ua)) return chromium ? 'Open the browser menu, then tap Add to Home screen.' : 'Open this site in Chrome to install it.';
  return chromium ? 'Use the install icon in the address bar.' : 'Open this site in Chrome or Edge to install it.';
}

export async function promptInstall(): Promise<void> {
  const e = deferred;
  if (!e) return;
  await e.prompt();
  await e.userChoice;
  deferred = null;
  emit();
}

/** Re-renders when the install prompt becomes available or the app gets installed. */
export function useInstallKind(): InstallKind {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    installKind,
    () => null,
  );
}
