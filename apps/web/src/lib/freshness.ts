const TRIED = 'plannerpromax:fresh-reload';

/**
 * Loads the newest build when this copy is out of date.
 * Compares this build's id with the server's /version.json, which no service worker caches.
 * On a mismatch it removes the service worker and its cached app files, then reloads once.
 * Plans live in IndexedDB and are not touched; cached NUSMods data is kept.
 */
export async function ensureLatest(): Promise<void> {
  if (import.meta.env.DEV) return;
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) return;
    const { id } = (await res.json()) as { id?: string };
    if (!id || id === import.meta.env.VITE_BUILD_ID) return sessionStorage.removeItem(TRIED);
    // Tried once for this build already: don't loop if something else is wrong.
    if (sessionStorage.getItem(TRIED) === id) return;
    sessionStorage.setItem(TRIED, id);
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== 'nusmods-api').map((k) => caches.delete(k)));
    }
    location.reload();
  } catch {
    // offline or blocked: keep running this copy
  }
}
