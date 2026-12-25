import { fileURLToPath, URL } from 'node:url';
import { defineProject } from 'vitest/config';

export default defineProject({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // slower laptops need more than the 5 s default for the flow tests
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'], testTimeout: 15_000 },
});
