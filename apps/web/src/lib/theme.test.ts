import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const init = readFileSync(resolve(import.meta.dirname, '../../public/theme-init.js'), 'utf8');
const key = 'plannerpromax:theme';
function boot(dark: boolean, saved?: string) {
  localStorage.clear();
  if (saved) localStorage.setItem(key, saved);
  document.documentElement.className = '';
  document.head.innerHTML = '<meta name="theme-color" content="#fbfbf9">';
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: dark, addEventListener: vi.fn() })),
  );
  // run the exact blocking script served in the HTML head, before React loads
  new Function(init)();
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('theme before the first paint', () => {
  it.each([true, false])('follows the device and persists System on a fresh visit (dark=%s)', (dark) => {
    boot(dark);
    expect(document.documentElement.classList.contains('dark')).toBe(dark);
    expect(document.documentElement.style.colorScheme).toBe(dark ? 'dark' : 'light');
    expect(document.querySelector('meta')?.content).toBe(dark ? '#0f0f11' : '#fbfbf9');
    expect(localStorage.getItem(key)).toBe('system');
  });
  it.each([
    ['light', true, false],
    ['dark', false, true],
    ['system', true, true],
  ] as const)('respects saved %s over the device', (saved, device, dark) => {
    boot(device, saved);
    expect(document.documentElement.classList.contains('dark')).toBe(dark);
    expect(localStorage.getItem(key)).toBe(saved);
  });
  it('still paints the device theme when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    boot(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
  it('uses the same default in React when the early script did not run', async () => {
    localStorage.clear();
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn() }));
    await import('./theme');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(key)).toBe('system');
  });
});
