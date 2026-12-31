import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { newModule } from '@plannerpromax/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../../../packages/curriculum/test/load';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { RemoveProgrammeDialog } from './remove-programme-dialog';
const data = loadConfig();
afterEach(async () => {
  cleanup();
  await db.plans.clear();
  await db.snapshots.clear();
  await db.meta.clear();
});

describe('direct minor removal', () => {
  it('previews, saves to the active plan and supports undo without losing a grade', async () => {
    const plan = await plans.create({
      name: 'My plan',
      matricYear: 2026,
      currentSem: 'Y1S2',
      degreeId: 'soc-ai',
      combination: { secondDegree: null, secondMajors: [], minors: ['minor-mathematics'], totalUnits: null },
      modules: [newModule({ id: 'm', code: 'MA1521', sem: 'Y1S1', final: true, grade: 'A' })],
    });
    const close = vi.fn();
    render(<RemoveProgrammeDialog data={data} plan={plan} kind="minor" id="minor-mathematics" onClose={close} />);
    expect(screen.getByText(/All courses, grades and semester placements are kept/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove minor' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(await plans.activePlanId()).toBe(plan.id);
    expect(await db.plans.count()).toBe(1);
    expect((await db.plans.get(plan.id))?.combination?.minors).toEqual([]);
    expect((await db.plans.get(plan.id))?.modules).toEqual(plan.modules);
    expect(await plans.undo(plan.id)).toContain('Removed minor');
    expect((await db.plans.get(plan.id))?.combination?.minors).toEqual(['minor-mathematics']);
    expect((await db.plans.get(plan.id))?.modules).toEqual(plan.modules);
  });
  it('cancel leaves the plan untouched', async () => {
    const plan = await plans.create({
      name: 'My plan',
      matricYear: 2026,
      currentSem: 'Y1S2',
      combination: { secondDegree: null, secondMajors: [], minors: ['minor-mathematics'], totalUnits: null },
    });
    const close = vi.fn();
    render(<RemoveProgrammeDialog data={data} plan={plan} kind="minor" id="minor-mathematics" onClose={close} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(close).toHaveBeenCalled();
    expect(await db.plans.get(plan.id)).toEqual(plan);
    expect(await db.snapshots.count()).toBe(0);
  });
});
