import { emptyPlan } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { desktopNav } from './lib/appearance';
import { db } from './lib/db';
import { setNewPlanOpen } from './lib/new-plan';
import { plans } from './lib/plans';
import { routeTree } from './routeTree.gen';

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  desktopNav.set('sidebar');
  setNewPlanOpen(false);
  await Promise.all([db.plans.clear(), db.meta.clear()]);
});

const backup = JSON.stringify(emptyPlan({ id: 'b', name: 'From backup', matricYear: 2025, currentSem: 'Y2S1' }));
const choose = (container: HTMLElement) =>
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [{ name: 'b.json', size: backup.length, text: async () => backup }] } });

function open(path: string) {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) });
  return { router, ...render(<RouterProvider router={router} />) };
}

it('opens the imported plan on Home and says so, when adding another plan', async () => {
  await plans.create({ name: 'First', matricYear: 2025, currentSem: 'Y2S1' });
  const { router, container } = open('/settings');
  await screen.findByRole('heading', { name: 'Settings and data' }, { timeout: 10_000 });
  act(() => setNewPlanOpen(true));
  await screen.findByText('Import a backup');
  choose(container);
  expect(await screen.findByText('Imported “From backup”. Switched to it.')).toBeTruthy();
  expect(screen.queryByText('Import a backup')).toBeNull();
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
}, 20_000);

it('says so on first-run setup too', async () => {
  const { container } = open('/');
  await screen.findByText('Import a backup', {}, { timeout: 10_000 });
  choose(container);
  expect(await screen.findByText('Imported “From backup”. Switched to it.')).toBeTruthy();
}, 20_000);

it('offers a sync code when adding another plan', async () => {
  await plans.create({ name: 'First', matricYear: 2025, currentSem: 'Y2S1' });
  open('/settings');
  await screen.findByRole('heading', { name: 'Settings and data' }, { timeout: 10_000 });
  act(() => setNewPlanOpen(true));
  fireEvent.click(await screen.findByRole('button', { name: /Have a plan on another device/ }));
  expect(await screen.findByRole('heading', { name: 'Enter your code' })).toBeTruthy();
}, 20_000);

it('keeps the dock when Ctrl/Cmd+B is pressed, and folds the sidebar when that is the menu', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width'), addEventListener() {}, removeEventListener() {} }));
  await plans.create({ name: 'First', matricYear: 2025, currentSem: 'Y2S1' });
  open('/settings');
  await screen.findByRole('heading', { name: 'Settings and data' }, { timeout: 10_000 });
  const press = () => fireEvent.keyDown(window, { key: 'b', metaKey: true });
  press();
  await waitFor(async () => expect((await db.meta.get('sidebarCollapsed'))?.value).toBe('1'));
  act(() => desktopNav.set('dock'));
  press();
  expect(localStorage.getItem('plannerpromax:desktop-nav')).toBe('dock');
}, 20_000);
