import { newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
});

describe('exchange sheet on the plan', () => {
  it('opens from an exchange semester, shows its mapped course, and closes on Escape', async () => {
    await plans.create({
      name: 'Test',
      matricYear: 2024,
      currentSem: 'Y2S1',
      exchangeSems: ['Y3S1'],
      exchangeHosts: { Y3S1: 'ETH Zurich' },
      modules: [newModule({ id: 'x', code: 'CS3230', sem: 'Y3S1', exchange: true, grading: 'EXCH', hostCourse: 'ETH 252-0026', mappingStatus: 'submitted' })],
    });
    const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/plan'] }) });
    render(<RouterProvider router={router} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Map exchange courses' }, { timeout: 10_000 }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/Exchange$/)).toBeTruthy();
    expect(within(sheet).getByText('ETH Zurich')).toBeTruthy();
    expect(within(sheet).getByText('CS3230')).toBeTruthy();
    expect(within(sheet).getByDisplayValue('ETH 252-0026')).toBeTruthy();
    // Links to the Exchange page with this semester selected.
    expect(
      within(sheet)
        .getByRole('link', { name: /Open Exchange page/ })
        .getAttribute('href'),
    ).toBe('/exchange?sem=Y3S1');
    // Still on the plan: the sheet sits over it.
    expect(router.state.location.pathname).toBe('/plan');

    fireEvent.keyDown(sheet, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Map exchange courses' })).toBeTruthy();
  });
});
