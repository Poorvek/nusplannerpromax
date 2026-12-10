import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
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

// ask early so the browser keeps plans across restarts; harmless if refused
void requestPersistentStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
