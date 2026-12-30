import { requirementProgress } from '@plannerpromax/curriculum';
import { newModule } from '@plannerpromax/domain';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { loadCurriculum } from '@/lib/curriculum';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { routeTree } from '@/routeTree.gen';

/** An answer to the NUS College question. */
const answer = async (name: string) => within(await screen.findByRole('radiogroup', { name: 'Are you a NUSC student?' }, { timeout: 10_000 })).getByRole('radio', { name });

afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
});

it('the NUS College question in Settings re-files courses and spaces, and switches back', async () => {
  const made = await plans.create({
    name: 'Test',
    matricYear: 2025,
    currentSem: 'Y1S1',
    degreeId: 'soc-cs',
    modules: [newModule({ id: 'a', code: 'NTW2001', sem: 'Y1S1', category: 'UE' })],
  });
  render(<RouterProvider router={createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/settings'] }) })} />);
  const chip = () => answer('Yes');
  const saved = async () => (await db.plans.get(made.id))!;

  fireEvent.click(await chip());
  await waitFor(async () => expect((await saved()).combination?.nusCollege).toBe(true));
  expect((await saved()).modules[0]!.category).toBe('NUSC-TWW');
  expect((await saved()).slots.map((s) => s.category)).toContain('NUSC-IEX');

  await waitFor(async () => expect((await chip()).getAttribute('aria-checked')).toBe('true'));
  fireEvent.click(await answer('No'));
  await waitFor(async () => expect((await saved()).combination).not.toHaveProperty('nusCollege'));
  expect((await saved()).modules[0]!.category).toBe('UE');
  expect((await saved()).slots.filter((s) => s.category.startsWith('NUSC'))).toEqual([]);
});

it('keeps an NUS College plan on intakes with published requirements until the choice is off', async () => {
  const made = await plans.create({
    name: 'Test',
    matricYear: 2025,
    currentSem: 'Y1S2',
    degreeId: 'biz-bba',
    modules: [newModule({ id: 'a', code: 'NTW2001', sem: 'Y1S1', category: 'UE', grade: 'A' })],
  });
  const data = await loadCurriculum();
  render(<RouterProvider router={createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/settings'] }) })} />);
  const chip = () => answer('Yes');
  const year = (name: string) => screen.getByRole<HTMLButtonElement>('radio', { name });
  const saved = async () => (await db.plans.get(made.id))!;
  const nusc = async () => ({
    spaces: (await saved()).slots.some((s) => s.category.startsWith('NUSC')),
    rows: requirementProgress(data, await saved())!.degree.requirements.some((r) => r.id.startsWith('nusc-')),
  });
  const kept = async () => expect((await saved()).modules).toMatchObject([{ id: 'a', code: 'NTW2001', sem: 'Y1S1', grade: 'A' }]);

  fireEvent.click(await chip());
  await waitFor(() => expect(year('AY2026/27').disabled).toBe(true));
  screen.getByText(/Answer No to the NUSC question to pick a greyed-out year/);
  expect(year('AY2024/25').disabled).toBe(true);
  fireEvent.click(year('AY2026/27'));
  expect((await saved()).matricYear).toBe(2025);
  expect((await chip()).getAttribute('aria-checked')).toBe('true');
  expect(await nusc()).toEqual({ spaces: true, rows: true });
  await kept();

  fireEvent.click(await answer('No'));
  await waitFor(() => expect(year('AY2026/27').disabled).toBe(false));
  fireEvent.click(year('AY2026/27'));
  await waitFor(async () => expect((await saved()).matricYear).toBe(2026));
  await waitFor(async () => expect(await chip()).toHaveProperty('disabled', true));
  expect((await chip()).getAttribute('aria-checked')).toBe('false');
  expect((await saved()).combination).not.toHaveProperty('nusCollege');
  expect(await nusc()).toEqual({ spaces: false, rows: false });
  await kept();

  fireEvent.click(year('AY2025/26'));
  await waitFor(async () => expect(await chip()).toHaveProperty('disabled', false));
  fireEvent.click(await chip());
  await waitFor(async () => expect(await nusc()).toEqual({ spaces: true, rows: true }));
  await kept();
  await plans.undo(made.id);
  expect(await nusc()).toEqual({ spaces: false, rows: false });
  await kept();
});

it('greys out a published intake whose NUS College requirements differ, and rebuilds the plan by switching off and on', async () => {
  const made = await plans.create({ name: 'Test', matricYear: 2024, currentSem: 'Y1S1', degreeId: 'chs-fass-economics', modules: [] });
  render(<RouterProvider router={createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/settings'] }) })} />);
  const chip = () => answer('Yes');
  const year = (name: string) => screen.getByRole<HTMLButtonElement>('radio', { name });
  const categories = async () => (await db.plans.get(made.id))!.slots.map((s) => s.category);

  fireEvent.click(await chip());
  await waitFor(() => expect(year('AY2025/26').disabled).toBe(true));
  expect(year('AY2023/24').disabled).toBe(false);
  expect(await categories()).toContain('NUSC-GST');

  fireEvent.click(await answer('No'));
  await waitFor(() => expect(year('AY2025/26').disabled).toBe(false));
  fireEvent.click(year('AY2025/26'));
  await waitFor(async () => expect((await db.plans.get(made.id))!.matricYear).toBe(2025));
  fireEvent.click(await chip());
  await waitFor(async () => expect(await categories()).toContain('NUSC-IEX'));
  expect(await categories()).not.toContain('NUSC-GST');
});
