import { defineConfig } from 'vitest/config';

// One runner for the whole workspace; each package or app is its own project.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*', 'api/_lib'],
  },
});
