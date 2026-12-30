import './lib/sync-state'; // first: takes a sync code out of the address before the router reads it
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { warmUp } from './components/app-shell';
import { toastInvalidPlan } from './components/toaster';
import './features/install/install'; // catches the browser's install offer, which comes once and early
import { db } from './lib/db';
import { ensureLatest } from './lib/freshness';
import { requestPersistentStorage } from './lib/persistence';
import { routeTree } from './routeTree.gen';
import './styles.css';

const router = createRouter({ routeTree, defaultPreload: 'intent', scrollRestoration: true });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

// Take a new version as soon as it is ready and reload once, so no browser keeps serving an old cached copy.
// Plans are saved on every change, so the reload loses nothing.
registerSW({ immediate: true });
// Safari can keep an old service worker. If the server has a newer build, drop it and reload.
void ensureLatest();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void ensureLatest());

window.addEventListener('unhandledrejection', toastInvalidPlan);

// ask early so the browser keeps plans across restarts; harmless if refused
void requestPersistentStorage();

const root = createRoot(document.getElementById('root')!);
// Plans live in IndexedDB. Some browsers block it (strict privacy settings, full disk), so say so instead of a blank page.
db.open().then(
  () => {
    // These pages stand alone, without a plan.
    if (!['/share', '/inbox', '/feedback'].includes(location.pathname)) void warmUp();
    // Loaded only on devices that use sync.
    void db.meta.get('sync').then((sync) => sync && import('./features/sync/sync').then((m) => m.startSync()));
    root.render(
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>,
    );
  },
  () => root.render(<StorageUnavailable />),
);

function StorageUnavailable() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 p-6 text-[15px]">
      <h1 className="m-0 text-2xl font-semibold">Can't save plans here</h1>
      <p className="m-0">This browser is blocking storage, so plans can't be saved.</p>
      <p className="m-0 text-muted">Try a normal (not private) window.</p>
      <p className="m-0 text-muted">Or allow site data in your browser settings.</p>
      <button type="button" onClick={() => location.reload()} className="mt-2 self-start rounded-lg bg-ink px-4 py-2 font-medium text-canvas">
        Try again
      </button>
    </main>
  );
}
