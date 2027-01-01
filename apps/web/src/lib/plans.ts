import { aimSpaces } from '@plannerpromax/curriculum';
import { emptyPlan, migratePlan, planSchema, PLAN_SCHEMA_VERSION, type Plan } from '@plannerpromax/domain';
import { loadedCurriculum } from './curriculum';
import { db, type PlannerDatabase } from './db';
import { newId } from './utils';

/** Undo history kept per plan. Older snapshots are pruned. */
export const SNAPSHOT_LIMIT = 50;

export class PlanValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(issues[0] ?? 'This change would make the plan invalid.');
    this.name = 'PlanValidationError';
  }
}

function validate(plan: Plan): Plan {
  const result = planSchema.safeParse(plan);
  if (!result.success) throw new PlanValidationError(result.error.issues.map((i) => i.message));
  return result.data;
}

/** Empty spaces ask for what the plan still needs, as they do on screen. See aimSpaces. */
function aim(draft: Plan) {
  const data = loadedCurriculum();
  if (data) draft.slots = aimSpaces(data, draft);
}

export function createPlanRepository(database: PlannerDatabase = db) {
  async function setActive(id: string) {
    await database.meta.put({ key: 'activePlanId', value: id });
  }

  return {
    async activePlanId(): Promise<string | null> {
      const entry = await database.meta.get('activePlanId');
      if (entry && (await database.plans.get(entry.value))) return entry.value;
      const newest = await database.plans.orderBy('updatedAt').last();
      return newest?.id ?? null;
    },

    setActive,

    async create(init: Pick<Plan, 'name' | 'matricYear' | 'currentSem'> & Partial<Plan>): Promise<Plan> {
      const plan = validate(emptyPlan({ id: newId(), ...init }));
      await database.transaction('rw', database.plans, database.meta, async () => {
        await database.plans.add(plan);
        await setActive(plan.id);
      });
      return plan;
    },

    /**
     * Apply a change to a copy, validate the whole plan, then save it with an undo snapshot.
     * Nothing is written if validation fails, so a bad edit can never corrupt saved data.
     */
    async update(id: string, reason: string, change: (draft: Plan) => void): Promise<Plan> {
      return database.transaction('rw', database.plans, database.snapshots, async () => {
        const current = await database.plans.get(id);
        if (!current) throw new Error('That plan no longer exists.');
        const draft = structuredClone(migratePlan(current) as Plan);
        aim(draft);
        change(draft);
        aim(draft);
        draft.updatedAt = new Date().toISOString();
        const next = validate(draft);
        await database.snapshots.add({ planId: id, createdAt: draft.updatedAt, reason, plan: current });
        const stale = await database.snapshots.where('planId').equals(id).reverse().sortBy('createdAt');
        const excess = stale
          .slice(SNAPSHOT_LIMIT)
          .map((s) => s.id!)
          .filter(Boolean);
        if (excess.length) await database.snapshots.bulkDelete(excess);
        await database.plans.put(next);
        return next;
      });
    },

    /** Restore the plan as it was before the most recent change. Returns what was undone, or null. */
    async undo(id: string): Promise<string | null> {
      return database.transaction('rw', database.plans, database.snapshots, async () => {
        const [latest] = await database.snapshots.where('planId').equals(id).reverse().sortBy('createdAt');
        if (!latest?.id) return null;
        await database.plans.put(migratePlan(latest.plan) as Plan);
        await database.snapshots.delete(latest.id);
        return latest.reason;
      });
    },

    async remove(id: string): Promise<void> {
      await database.transaction('rw', database.plans, database.snapshots, database.meta, async () => {
        await database.plans.delete(id);
        await database.snapshots.where('planId').equals(id).delete();
        const active = await database.meta.get('activePlanId');
        if (active?.value === id) await database.meta.delete('activePlanId');
      });
    },

    /** Import a backup file exported from this app. Always adds a new plan. */
    async importBackup(raw: unknown, fallbackName = 'Imported plan'): Promise<Plan> {
      const file = migratePlan(raw) as Plan | null;
      const version: unknown = file?.schemaVersion;
      if (typeof version === 'number' && version > PLAN_SCHEMA_VERSION)
        throw new PlanValidationError(['This app is older than this backup. Reload the page, then import it again.']);
      if (version !== PLAN_SCHEMA_VERSION) throw new PlanValidationError(['This file is not an NUS PlannerProMax backup.']);
      const plan = validate({ ...file!, id: newId(), name: file!.name || fallbackName, updatedAt: new Date().toISOString() });
      await database.transaction('rw', database.plans, database.meta, async () => {
        await database.plans.add(plan);
        await setActive(plan.id);
      });
      return plan;
    },
  };
}

export const plans = createPlanRepository();
