import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Each build gets an id. The app compares it with /version.json to spot an old copy a browser keeps serving.
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now());
process.env.VITE_BUILD_ID = BUILD_ID;

export default defineConfig({
  plugins: [
    {
      name: 'build-id',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) });
      },
    },
    // must run before the React plugin so generated routes are compiled
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'NUS PlannerProMax: degree planner',
        short_name: 'PlannerProMax',
        description: 'Plan modules, requirements, exchange and GPA in one place. Unofficial; not affiliated with NUS.',
        theme_color: '#18181b',
        background_color: '#f6f6f3',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        navigateFallback: '/index.html',
        // Server endpoints answer for themselves, e.g. a screenshot opened from the inbox.
        navigateFallbackDenylist: [/^\/api\//],
        // NUSMods data changes rarely within a semester: serve cached copies first, refresh in the background
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.nusmods\.com\/v2\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'nusmods-api', expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 7 } },
          },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
