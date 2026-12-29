import { newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
});

it('the NUS College chip in Settings re-files courses and spaces, and switches back', async () => {
  const made = await plans.create({
    name: 'Test',
    matricYear: 2025,
    currentSem: 'Y1S1',
    degreeId: 'soc-cs',
    modules: [newModule({ id: 'a', code: 'NTW2001', sem: 'Y1S1', category: 'UE' })],
  });
  render(<RouterProvider router={createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/settings'] }) })} />);
  const chip = () => screen.findByRole('button', { name: 'NUS College student' }, { timeout: 10_000 });
  const saved = async () => (await db.plans.get(made.id))!;

  fireEvent.click(await chip());
  await waitFor(async () => expect((await saved()).combination?.nusCollege).toBe(true));
  expect((await saved()).modules[0]!.category).toBe('NUSC-TWW');
  expect((await saved()).slots.map((s) => s.category)).toContain('NUSC-IEX');

  await waitFor(async () => expect((await chip()).getAttribute('aria-pressed')).toBe('true'));
  fireEvent.click(await chip());
  await waitFor(async () => expect((await saved()).combination).not.toHaveProperty('nusCollege'));
  expect((await saved()).modules[0]!.category).toBe('UE');
  expect((await saved()).slots.filter((s) => s.category.startsWith('NUSC'))).toEqual([]);
});
