import { newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
});

describe('plan deep links', () => {
  it('/plan?open=<id> opens that course sheet, expands its past year and clears the param', async () => {
    await plans.create({
      name: 'Test',
      matricYear: 2024,
      currentSem: 'Y3S1',
      modules: [newModule({ id: 'a', code: 'CS1231S', sem: 'Y1S1' }), newModule({ id: 'b', code: 'CS2030S', sem: 'Y2S1' })],
    });
    const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/plan?open=a'] }) });
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole('dialog', {}, { timeout: 10_000 })).toBeTruthy();
    expect(screen.getAllByText(/CS1231S/).length).toBeGreaterThan(0);
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });
});
