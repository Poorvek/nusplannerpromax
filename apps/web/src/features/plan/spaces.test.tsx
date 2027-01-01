import { newModule, type Slot } from '@plannerpromax/domain';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { useActivePlan } from '@/lib/hooks';
import { PlanContext } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { PlanBoard } from './plan-board';
import { groupSpaces, spaceLook } from './plan-items';

const space = (id: string, over: Partial<Slot> = {}): Slot => ({
  id,
  sem: 'Y3S1',
  units: 4,
  category: 'UE',
  programme: 'Primary degree',
  label: 'Unrestricted electives',
  detail: '',
  codes: [],
  kind: 'elective',
  ...over,
});
const minor = space('m', { programme: 'Minor: Entrepreneurship', label: 'Entrepreneurship: Advanced entrepreneurship', kind: 'basket', codes: ['IS3251'] });

function Board() {
  const state = useActivePlan();
  if (state.status !== 'ready') return null;
  return (
    <PlanContext.Provider value={{ plan: state.plan, semesters: state.semesters }}>
      <PlanBoard />
    </PlanContext.Provider>
  );
}

let planId = '';
beforeEach(async () => {
  const plan = await plans.create({
    name: 'Test',
    matricYear: 2025,
    currentSem: 'Y2S2',
    modules: [newModule({ id: 'a', code: 'CS1101S', sem: 'Y1S1' }), newModule({ id: 'b', code: 'CS2030S', sem: 'Y2S2' })],
    slots: [space('1'), minor, space('2'), space('3')],
  });
  planId = plan.id;
  const router = createRouter({ routeTree: createRootRoute({ component: Board }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  render(<RouterProvider router={router} />);
});
afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
});

it('groups spaces for the same thing, but not ones with a suggested course', () => {
  const suggest = { code: 'X', title: '', units: 4 };
  expect(groupSpaces([space('1'), minor, space('2'), space('3', { units: 8 }), space('4', { suggest })]).map((g) => g.map((x) => x.id))).toEqual([['1', '2'], ['m'], ['3'], ['4']]);
});

it('says what each space is for', () => {
  expect(spaceLook(minor)).toMatchObject({ name: 'Advanced entrepreneurship', sub: 'Minor · Entrepreneurship' });
  expect(spaceLook(space('1'))).toMatchObject({ name: 'Unrestricted elective', sub: '' });
  expect(spaceLook(space('1', { category: 'GE-SS', label: 'GE · Singapore Studies' }))).toMatchObject({ name: 'Singapore Studies', sub: 'GE' });
});

it('opens a group one by one and keeps it open when one leaves', async () => {
  const count = await screen.findByRole('button', { name: '3 spaces for Unrestricted elective: show each' });
  expect(screen.queryByText('Elective 1')).toBeNull();
  fireEvent.click(count);
  expect(screen.getByText('Elective 3')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Options for Unrestricted electives' })[0]!);
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  await waitFor(() => expect(screen.queryByText('Elective 3')).toBeNull());
  expect(screen.getByText('Elective 2')).toBeTruthy();
  expect((await db.plans.get(planId))!.slots.map((s) => s.id)).toEqual(['m', '2', '3']);
});

it('folds any year, the current one too', async () => {
  expect(await screen.findByRole('button', { name: /^CS2030S/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^CS1101S/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Hide Year 2' }));
  expect(screen.queryByRole('button', { name: /^CS2030S/ })).toBeNull();
  expect(screen.getByRole('heading', { name: /Year 2.*4u/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show Year 2' }));
  expect(screen.getByRole('button', { name: /^CS2030S/ })).toBeTruthy();
});
