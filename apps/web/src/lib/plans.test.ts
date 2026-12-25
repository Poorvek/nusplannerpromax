import { newModule, PLAN_SCHEMA_VERSION } from '@plannerpromax/domain';
import { afterEach, describe, expect, it } from 'vitest';
import { PlannerDatabase } from './db';
import { createPlanRepository, PlanValidationError, SNAPSHOT_LIMIT } from './plans';

let n = 0;
const fresh = () => {
  const database = new PlannerDatabase(`test-${++n}`);
  return { database, repo: createPlanRepository(database) };
};
let open: PlannerDatabase[] = [];
afterEach(async () => {
  await Promise.all(open.map((d) => d.delete()));
  open = [];
});

describe('plan repository', () => {
  it('creates a plan, makes it active, and survives reopening the database', async () => {
    const { database, repo } = fresh();
    const plan = await repo.create({ name: 'Main', matricYear: 2025, currentSem: 'Y2S1' });
    expect(await repo.activePlanId()).toBe(plan.id);
    database.close();
    const reopened = new PlannerDatabase(database.name);
    open.push(reopened);
    expect((await reopened.plans.get(plan.id))?.name).toBe('Main');
  });

  it('validates every change and writes nothing when it is invalid', async () => {
    const { database, repo } = fresh();
    open.push(database);
    const plan = await repo.create({ name: 'Main', matricYear: 2025, currentSem: 'Y2S1' });
    await repo.update(plan.id, 'Added IS3150', (d) => void d.modules.push(newModule({ id: 'a', code: 'IS3150', sem: 'Y2S2' })));
    await expect(repo.update(plan.id, 'Added a duplicate', (d) => void d.modules.push(newModule({ id: 'b', code: 'IS3150', sem: 'Y3S1' })))).rejects.toBeInstanceOf(
      PlanValidationError,
    );
    expect((await database.plans.get(plan.id))?.modules).toHaveLength(1);
  });

  it('undoes changes in reverse order and caps the history', async () => {
    const { database, repo } = fresh();
    open.push(database);
    const plan = await repo.create({ name: 'Main', matricYear: 2025, currentSem: 'Y2S1' });
    await repo.update(plan.id, 'Renamed to A', (d) => void (d.name = 'A'));
    await repo.update(plan.id, 'Renamed to B', (d) => void (d.name = 'B'));
    expect(await repo.undo(plan.id)).toBe('Renamed to B');
    expect((await database.plans.get(plan.id))?.name).toBe('A');
    for (let i = 0; i < SNAPSHOT_LIMIT + 5; i++) await repo.update(plan.id, `Edit ${i}`, (d) => void (d.targetGpa = 4));
    expect(await database.snapshots.where('planId').equals(plan.id).count()).toBe(SNAPSHOT_LIMIT);
  });

  it('imports a backup as a new plan and rejects other files', async () => {
    const { database, repo } = fresh();
    open.push(database);
    const plan = await repo.create({ name: 'Main', matricYear: 2025, currentSem: 'Y2S1' });
    const imported = await repo.importBackup(JSON.parse(JSON.stringify(plan)));
    expect(imported.id).not.toBe(plan.id);
    expect(imported.name).toBe('Main');
    expect(await repo.activePlanId()).toBe(imported.id);
    await expect(repo.importBackup({ hello: 'world' })).rejects.toThrow(/not an NUS PlannerProMax backup/);
  });

  it('refuses a backup from a newer version by saying the app is older, and one with no version as before', async () => {
    const { database, repo } = fresh();
    open.push(database);
    const plan = await repo.create({ name: 'Main', matricYear: 2025, currentSem: 'Y2S1' });
    await expect(repo.importBackup({ ...plan, schemaVersion: PLAN_SCHEMA_VERSION + 1 })).rejects.toThrow(/app is older than this backup/);
    await expect(repo.importBackup({ ...plan, schemaVersion: undefined })).rejects.toThrow(/not an NUS PlannerProMax backup/);
    expect(await database.plans.count()).toBe(1);
  });
});

describe('database rename', () => {
  it('copies plans from the old PlannerMax database once, and leaves the old one in place', async () => {
    const legacy = new PlannerDatabase(`legacy-${++n}`, null);
    const plan = await createPlanRepository(legacy).create({ name: 'Old', matricYear: 2024, currentSem: 'Y3S1' });
    legacy.close();

    const renamed = new PlannerDatabase(`renamed-${n}`, legacy.name);
    open.push(renamed, legacy);
    expect((await renamed.plans.get(plan.id))?.name).toBe('Old');
    expect(await renamed.meta.get('activePlanId')).toEqual({ key: 'activePlanId', value: plan.id });

    // A second open does not copy again over newer work.
    await renamed.plans.update(plan.id, { name: 'New' });
    renamed.close();
    const again = new PlannerDatabase(renamed.name, legacy.name);
    open.push(again);
    expect((await again.plans.get(plan.id))?.name).toBe('New');
  });
});
