import { newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from './lib/db';
import { plans } from './lib/plans';
import { routeTree } from './routeTree.gen';

afterEach(async () => {
  cleanup();
  localStorage.removeItem('plannerpromax:home-more-open');
  await Promise.all([db.plans.clear(), db.snapshots.clear(), db.meta.clear()]);
});

function open(path: string) {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) });
  render(<RouterProvider router={router} />);
  return router;
}

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`)) as HTMLInputElement;

describe('saved plan syncing', () => {
  it('switches settings to the active plan and refreshes saved fields after undo', async () => {
    const first = await plans.create({ name: 'First plan', matricYear: 2025, currentSem: 'Y1S1', suTotal: 32 });
    const second = await plans.create({ name: 'Second plan', matricYear: 2025, currentSem: 'Y1S1', suTotal: 12 });
    await plans.setActive(first.id);
    open('/settings');
    await screen.findByLabelText('Plan name');
    expect(field('Plan name').value).toBe('First plan');
    await plans.setActive(second.id);
    await waitFor(() => expect(field('Plan name').value).toBe('Second plan'));
    expect(field('Total S/U units').value).toBe('12');
    fireEvent.change(field('Plan name'), { target: { value: 'Edited plan' } });
    fireEvent.blur(field('Plan name'));
    await waitFor(async () => expect((await db.plans.get(second.id))?.name).toBe('Edited plan'));
    // Undo only once the page shows the new name, as a student would.
    await screen.findAllByText('Edited plan');
    await plans.undo(second.id);
    await waitFor(() => expect(field('Plan name').value).toBe('Second plan'));
    fireEvent.blur(field('Plan name'));
    expect((await db.plans.get(first.id))?.name).toBe('First plan');
    expect((await db.plans.get(second.id))?.name).toBe('Second plan');
  });

  it('updates GPA across page navigation after a course result, removal and undo', async () => {
    const plan = await plans.create({ name: 'Sync plan', matricYear: 2025, currentSem: 'Y1S1', modules: [newModule({ id: 'course', code: 'CS1010', sem: 'Y1S1', units: 6 })] });
    const router = open('/');
    const gpa = () => screen.getByRole('region', { name: 'GPA' });
    fireEvent.click(await screen.findByRole('button', { name: 'Progress and GPA', expanded: false }));
    await screen.findByRole('heading', { name: 'GPA' });
    await plans.update(plan.id, 'Recorded grade', d => { Object.assign(d.modules[0]!, { grade: 'A', final: true }); });
    await waitFor(() => expect(gpa().textContent).toContain('5.00'));
    await router.navigate({ to: '/requirements' });
    await screen.findByRole('heading', { name: /Degree/ });
    await router.navigate({ to: '/' });
    await screen.findByRole('heading', { name: 'GPA' });
    expect(gpa().textContent).toContain('5.00');
    await plans.update(plan.id, 'Removed course', d => { d.modules = []; });
    await waitFor(() => expect(gpa().textContent).not.toContain('5.00'));
    await plans.undo(plan.id);
    await waitFor(() => expect(gpa().textContent).toContain('5.00'));
  });
});
