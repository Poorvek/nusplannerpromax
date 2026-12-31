import { newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
});
const open = () => render(<RouterProvider router={createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/settings'] }) })} />);
const group = (name: string) => screen.findByRole('radiogroup', { name }, { timeout: 10_000 });
const space = { id: 's', sem: 'Y3S1', units: 4, category: 'UE', label: 'My space', detail: '', programme: 'Primary degree', codes: [], kind: 'elective' as const };
const course = () => newModule({ id: 'a', code: 'CS1101S', sem: 'Y1S1', category: 'CORE', grade: 'A', final: true });

it('opens for a degree the app does not know', async () => {
  await plans.create({ name: 'Known', matricYear: 2025, currentSem: 'Y1S1', degreeId: 'soc-cs' });
  open();
  await group('Residential college');
  cleanup();
  await plans.create({ name: 'Old', matricYear: 2025, currentSem: 'Y1S1', degreeId: 'gone-degree' });
  open();
  await group('Matriculation year');
  expect(screen.queryByRole('radiogroup', { name: 'Residential college' })).toBeNull();
  expect(screen.queryByText(/Something went wrong/)).toBeNull();
});

it('changing the intake year, or living in a college without its programme, adds no spaces', async () => {
  const made = await plans.create({ name: 'Mine', matricYear: 2024, currentSem: 'Y2S1', degreeId: 'soc-cs', modules: [course()], slots: [space] });
  const saved = async () => (await db.plans.get(made.id))!;
  open();
  // The other years show once the degree data has loaded.
  fireEvent.click(await screen.findByRole('radio', { name: 'AY2025/26' }, { timeout: 10_000 }));
  await waitFor(async () => expect((await saved()).matricYear).toBe(2025));
  expect((await saved()).slots).toEqual(made.slots);
  await plans.update(
    made.id,
    'residence',
    (d) => void (d.combination = { secondDegree: null, secondMajors: [], minors: [], totalUnits: null, residentialCollege: 'rc4', utcp: false }),
  );
  await waitFor(async () =>
    expect(
      within(await group('Residential college'))
        .getByRole('radio', { name: 'Residential College 4' })
        .getAttribute('aria-checked'),
    ).toBe('true'),
  );
  fireEvent.click(within(await group('Residential college')).getByRole('radio', { name: 'No RC' }));
  await waitFor(async () => expect((await saved()).combination?.residentialCollege).toBeUndefined());
  expect((await saved()).slots).toEqual(made.slots);
});

it('adds a minor to a plan already made, and removes it again', async () => {
  const made = await plans.create({ name: 'Mine', matricYear: 2025, currentSem: 'Y2S1', degreeId: 'soc-cs', modules: [course()], slots: [space] });
  const saved = async () => (await db.plans.get(made.id))!;
  open();
  fireEvent.change(await screen.findByRole('combobox', { name: 'Search minors' }, { timeout: 10_000 }), { target: { value: 'Mathematics' } });
  fireEvent.click(within(screen.getByRole('list', { name: 'Minors results' })).getAllByRole('button', { name: /^Mathematics/ })[0]!);
  await waitFor(async () => expect((await saved()).combination?.minors).toEqual(['minor-mathematics']));
  expect((await saved()).modules).toEqual(made.modules);
  expect((await saved()).slots.some((s) => s.programme === 'Minor: Mathematics')).toBe(true);
  fireEvent.click(await screen.findByRole('button', { name: 'Remove Mathematics' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Remove minor' }));
  await waitFor(async () => expect((await saved()).combination?.minors).toEqual([]));
  expect((await saved()).modules).toEqual(made.modules);
  expect((await saved()).slots.some((s) => s.programme.startsWith('Minor'))).toBe(false);
});
