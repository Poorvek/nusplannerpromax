import { newModule, type Plan } from '@plannerpromax/domain';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportPlanFile } from './backup';
import { db } from './db';
import { useActivePlan } from './hooks';
import { plans } from './plans';

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await db.plans.clear();
  await db.snapshots.clear();
  await db.meta.clear();
});

/** A stored plan the schema now rejects: the same unfinished course twice. */
async function invalidPlan(): Promise<Plan> {
  const plan = await plans.create({ name: 'Main', matricYear: 2025, currentSem: 'Y2S1' });
  const bad = { ...plan, modules: [newModule({ id: 'a', code: 'CS1101S', sem: 'Y1S1' }), newModule({ id: 'b', code: 'CS1101S', sem: 'Y1S2' })] };
  await db.plans.put(bad);
  return bad;
}

describe('a stored plan that fails validation', () => {
  it('is returned with its problems, and a valid one without', async () => {
    await plans.create({ name: 'Fine', matricYear: 2025, currentSem: 'Y2S1' });
    const view = renderHook(() => useActivePlan());
    await waitFor(() => expect(view.result.current.status).toBe('ready'));
    expect(view.result.current).not.toHaveProperty('problems.0');
    await invalidPlan();
    await waitFor(() => expect(view.result.current).toHaveProperty('problems.0', 'CS1101S is already in your plan'));
  });

  it('can still be downloaded as a backup', async () => {
    const plan = await invalidPlan();
    let file: Blob | undefined;
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => ((file = b), 'blob:x'), revokeObjectURL: () => undefined }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await exportPlanFile(plan);
    expect(file!.size).toBeGreaterThan(0);
  });

  it('can be undone back to a valid plan', async () => {
    const plan = await invalidPlan();
    await db.snapshots.add({ planId: plan.id, createdAt: plan.updatedAt, reason: 'Added CS1101S', plan: { ...plan, modules: plan.modules.slice(0, 1) } });
    const view = renderHook(() => useActivePlan());
    await waitFor(() => expect(view.result.current).toHaveProperty('problems.0'));
    await plans.undo(plan.id);
    await waitFor(() => expect(view.result.current).not.toHaveProperty('problems.0'));
  });
});
