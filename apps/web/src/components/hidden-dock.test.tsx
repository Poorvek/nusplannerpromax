import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { desktopNav, dockMode } from '@/lib/appearance';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  await db.plans.clear();
});

it('replaces the hidden dock with a working menu and restores the dock from Appearance', async () => {
  await plans.create({ name: 'Test', matricYear: 2025, currentSem: 'Y2S2' });
  dockMode.set('hidden');
  desktopNav.set('dock');
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('min-width'), addEventListener() {}, removeEventListener() {} }));
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/plan'] }) });
  render(<RouterProvider router={router} />);
  const toggles = await screen.findAllByRole('button', { name: 'Open navigation' });
  expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
  fireEvent.click(toggles[0]!);
  const menu = await screen.findByRole('navigation', { name: 'Main' });
  fireEvent.click(within(menu).getByRole('link', { name: 'Explore' }));
  expect(await screen.findByRole('heading', { name: 'Dates and what ifs' })).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Open navigation' })[0]!);
  fireEvent.click(await screen.findByRole('link', { name: 'Settings and data' }));
  fireEvent.click(await screen.findByRole('tab', { name: 'Appearance' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Auto-hide' }));
  expect(await screen.findByRole('button', { name: /Move dock/ })).toBeTruthy();
});
