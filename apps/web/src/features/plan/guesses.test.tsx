import { newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { useActivePlan } from '@/lib/hooks';
import { PlanContext } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { PlanBoard } from './plan-board';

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
const stored = async () => (await db.plans.get(planId))!.modules;
const assumedCodes = async () =>
  (await stored())
    .filter((m) => m.assumed)
    .map((m) => m.code)
    .sort();

beforeEach(async () => {
  const plan = await plans.create({
    name: 'Test',
    matricYear: 2024,
    currentSem: 'Y3S1',
    modules: [
      newModule({ id: 'a', code: 'CS1231S', sem: 'Y1S1', assumed: true }),
      newModule({ id: 'b', code: 'CS1101S', sem: 'Y1S2', assumed: true }),
      newModule({ id: 'c', code: 'CS2030S', sem: 'Y2S1', assumed: true }),
    ],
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

describe('guessed courses on the board', () => {
  it('marks guesses and expands past years that have them', async () => {
    expect(await screen.findByRole('button', { name: /^CS1231S/ })).toBeTruthy();
    expect(screen.getAllByText('Guess')).toHaveLength(3);
  });

  it('clears the guess with Looks right', async () => {
    fireEvent.click(await screen.findByRole('button', { name: /^CS1231S/ }));
    expect(await screen.findByText('We guessed you took this here.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Looks right/ }));
    await waitFor(async () => expect(await assumedCodes()).toEqual(['CS1101S', 'CS2030S']));
    await waitFor(() => expect(screen.queryByText('We guessed you took this here.')).toBeNull());
  });

  it('clears the guess when the course is moved from the sheet', async () => {
    fireEvent.click(await screen.findByRole('button', { name: /^CS2030S/ }));
    fireEvent.click(await screen.findByRole('radio', { name: /^Y2 S2|^Y2 Sem 2/ }));
    await waitFor(async () => expect(await assumedCodes()).toEqual(['CS1101S', 'CS1231S']));
  });

  it('confirms every guess in a year at once, as one undo step', async () => {
    const buttons = await screen.findAllByRole('button', { name: /guess.* Confirm all/ }, { timeout: 5000 });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]!);
    // Saves go through IndexedDB: allow for a busy machine when the whole suite runs at once.
    await waitFor(async () => expect(await assumedCodes()).toEqual(['CS2030S']), { timeout: 5000 });
    await waitFor(() => expect(within(document.body).getAllByText('Guess')).toHaveLength(1), { timeout: 5000 });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await assumedCodes()).toEqual(['CS1101S', 'CS1231S', 'CS2030S']), { timeout: 5000 });
  });
});

describe('quick grade button', () => {
  it('records a grade from beside a finished course', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Add grade for CS1231S' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Grade for CS1231S' })).getByRole('button', { name: 'A-' }));
    await waitFor(async () => expect((await stored()).find((m) => m.code === 'CS1231S')).toMatchObject({ grade: 'A-', final: true, assumed: false }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Add grade for CS1231S' })).toBeNull());
  });
});
