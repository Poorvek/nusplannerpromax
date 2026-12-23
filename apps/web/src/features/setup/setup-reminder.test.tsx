import { emptyPlan, newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { SetupReminder, showSetupReminder } from './setup-reminder';

const plan = emptyPlan({
  id: 'p1',
  name: 'Test',
  matricYear: 2024,
  modules: [
    newModule({ id: 'a', code: 'CS1231S', sem: 'Y1S1', assumed: true }),
    newModule({ id: 'b', code: 'CS2030S', sem: 'Y2S2', assumed: true }),
    newModule({ id: 'c', code: 'CS1101S', sem: 'Y1S1' }),
  ],
});

afterEach(async () => {
  cleanup();
  await db.meta.delete('setupReminderDismissedAt');
});

describe('setup reminder', () => {
  it('shows while guesses remain, and again 7 days after Later', () => {
    const now = Date.parse('2026-12-09T12:00:00Z');
    expect(showSetupReminder(plan, undefined, now)).toBe(true);
    expect(showSetupReminder(plan, '2026-12-05T12:00:00Z', now)).toBe(false);
    expect(showSetupReminder(plan, '2026-12-02T12:00:00Z', now)).toBe(true);
    expect(showSetupReminder({ ...plan, modules: plan.modules.map((m) => ({ ...m, assumed: undefined })) }, undefined, now)).toBe(false);
  });

  it('names the count and years, links to the plan and hides on Later', async () => {
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <SetupReminder plan={plan} /> }),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    render(<RouterProvider router={router} />);
    const region = await screen.findByRole('region', { name: 'Setup reminder' });
    expect(region.textContent).toContain('2 courses from Y1–Y2 are guesses.');
    expect(screen.getByRole('link', { name: 'Check now' }).getAttribute('href')).toBe('/plan?show=a');
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Setup reminder' })).toBeNull());
    expect(await db.meta.get('setupReminderDismissedAt')).toBeTruthy();
  });
});
