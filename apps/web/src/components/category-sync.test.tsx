import { newModule, type Plan } from '@plannerpromax/domain';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { CategorySync } from './category-sync';

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await db.plans.clear();
  await db.snapshots.clear();
});
const none = { secondDegree: null, secondMajors: [], minors: [], totalUnits: null };
const space = { id: 's', sem: null, units: 4, category: 'GE-SS', label: 'GE · Singapore Studies', detail: '', programme: 'Primary degree', codes: [], kind: 'elective' as const };
/** The state 2.2.6 left behind: a GE course filed as an elective, and its pillar back as a space to fill. */
async function left(wasIn: Plan['combination']) {
  const course = newModule({ id: 'a', code: 'GESS1025', sem: 'Y2S1', category: 'UE', grade: 'B', final: true });
  const made = await plans.create({ name: 'Mine', matricYear: 2025, currentSem: 'Y2S2', degreeId: 'soc-bais', modules: [course], slots: [space], combination: wasIn });
  localStorage.setItem(`category-repair-v1:${made.id}`, '1');
  return plans.update(made.id, 'Changed', (d) => void (d.combination = none));
}
const saved = async (id: string) => (await db.plans.get(id))!;

it('counts GE courses again in a plan that had left a residential college programme', async () => {
  const plan = await left({ ...none, residentialCollege: 'rc4', utcp: true });
  render(<CategorySync plan={plan} semesters={[]} />);
  await waitFor(async () => expect((await saved(plan.id)).modules[0]!.category).toBe('GE-SS'), { timeout: 10_000 });
  const now = await saved(plan.id);
  expect(now.modules[0]).toMatchObject({ sem: 'Y2S1', grade: 'B', final: true });
  expect(now.slots.some((s) => s.category === 'GE-SS')).toBe(false);
});

it('leaves a plan that was never in a college as the student filed it', async () => {
  const plan = await left(none);
  render(<CategorySync plan={plan} semesters={[]} />);
  await waitFor(() => expect(localStorage.getItem(`college-repair-v1:${plan.id}`)).toBe('1'), { timeout: 10_000 });
  await new Promise((r) => setTimeout(r, 200));
  expect((await saved(plan.id)).modules[0]!.category).toBe('UE');
});
