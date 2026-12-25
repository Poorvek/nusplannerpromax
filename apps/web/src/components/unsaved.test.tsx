import { newModule, type Plan } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GradeButton } from '@/features/plan/plan-items';
import { db } from '@/lib/db';
import { PlanContext } from '@/lib/plan-context';
import { PlanValidationError, plans } from '@/lib/plans';
import { GradingSync } from './grading-sync';
import { savePlan, Toaster, toastInvalidPlan } from './toaster';

vi.mock('@/lib/course-facts', () => ({ useCourseFacts: () => facts }));
const facts = () => ({ csu: true });

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.plans.clear();
  await db.snapshots.clear();
  await db.meta.clear();
});

async function invalidPlan(): Promise<Plan> {
  const plan = await plans.create({ name: 'Main', matricYear: 2025, currentSem: 'Y2S1' });
  const bad = { ...plan, modules: [newModule({ id: 'a', code: 'CS1101S', sem: 'Y1S1' }), newModule({ id: 'b', code: 'CS1101S', sem: 'Y1S2' })] };
  await db.plans.put(bad);
  return bad;
}

describe('a change that cannot be saved', () => {
  it('says so when a result is picked on a course card', async () => {
    const plan = await invalidPlan();
    render(
      <PlanContext.Provider value={{ plan, semesters: [] }}>
        <GradeButton m={plan.modules[0]!} />
        <Toaster planId={plan.id} />
      </PlanContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /CS1101S/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'A' }));
    await screen.findByText('Not saved. CS1101S is already in your plan');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('reports failure to the caller, and success without a note', async () => {
    const plan = await invalidPlan();
    render(<Toaster planId={plan.id} />);
    expect(await savePlan(plan.id, 'Renamed', (d) => void (d.name = 'B'))).toBe(false);
    await screen.findByText(/^Not saved\./);
    cleanup();
    render(<Toaster planId={plan.id} />);
    expect(await savePlan(plan.id, 'Removed a copy', (d) => void d.modules.pop())).toBe(true);
    expect(screen.queryByText(/^Not saved\./)).toBeNull();
  });

  it('says so for an uncaught validation failure only', async () => {
    render(<Toaster planId="p" />);
    toastInvalidPlan({ reason: new Error('Failed to fetch') } as PromiseRejectionEvent);
    expect(screen.queryByText(/Not saved/)).toBeNull();
    toastInvalidPlan({ reason: new PlanValidationError(['CS1101S is already in your plan']) } as PromiseRejectionEvent);
    await screen.findByText('Not saved. CS1101S is already in your plan');
  });

  it('stays quiet for a background repair', async () => {
    const plan = await invalidPlan();
    const update = vi.spyOn(plans, 'update');
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    render(
      <>
        <GradingSync plan={plan} semesters={[]} />
        <Toaster planId={plan.id} />
      </>,
    );
    await waitFor(() => expect(update).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 100));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect(screen.queryByText(/Not saved/)).toBeNull();
  });
});
