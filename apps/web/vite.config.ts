import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { packCourses } from './src/lib/course-pack';

// Each build gets an id. The app compares it with /version.json to spot an old copy a browser keeps serving.
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now());
process.env.VITE_BUILD_ID = BUILD_ID;
// The version people see, from package.json: 2.0.0 shows as 2.0. Raise it with each release.
process.env.VITE_APP_VERSION = pkg.version.replace(/\.0$/, '');

export default defineConfig({
  plugins: [
    {
      name: 'pack-course-catalogue',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/config/course-catalogue.json')) return { code: JSON.stringify(packCourses(JSON.parse(code))), map: null };
      },
    },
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
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'NUS PlannerProMax: degree planner',
        short_name: 'PlannerProMax',
        description: 'Plan modules, requirements, exchange and GPA in one place. Unofficial; not affiliated with NUS.',
        theme_color: '#18181b',
        background_color: '#f6f6f3',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // Server endpoints answer for themselves, e.g. a screenshot opened from the inbox.
        navigateFallbackDenylist: [/^\/api\//],
        // NUSMods data is not cached here: lib/nusmods.ts keeps it in IndexedDB, and a second copy would make it older than it says.
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Libraries change far less often than the app, so browsers keep them across releases.
            { name: 'vendor', test: /node_modules\/(react|react-dom|scheduler|dexie|dexie-react-hooks|zod|@tanstack)\// },
            // Always needed together: one request in place of about 40.
            { name: 'degree-rules', test: /\/config\/(faculties\/|course-research\/|nus-college)/ },
          ],
        },
      },
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
