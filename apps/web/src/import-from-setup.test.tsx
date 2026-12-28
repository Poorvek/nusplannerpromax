import { emptyPlan } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { db } from './lib/db';
import { setNewPlanOpen } from './lib/new-plan';
import { plans } from './lib/plans';
import { routeTree } from './routeTree.gen';

afterEach(async () => {
  cleanup();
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
