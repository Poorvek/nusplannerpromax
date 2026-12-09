import { buildSemesters, planSchema, type Plan, type Semester } from '@plannerpromax/domain';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from './db';
import { plans } from './plans';

export type ActivePlanState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'ready'; plan: Plan; semesters: Semester[] };

/** The plan the user is working on, kept live: any write to IndexedDB re-renders its readers. */
export function useActivePlan(): ActivePlanState {
  const plan = useLiveQuery(async () => {
    const id = await plans.activePlanId();
    const raw = id ? await db.plans.get(id) : undefined;
    if (!raw) return null;
    // Plans saved by an older version gain new fields with their defaults when read.
    const parsed = planSchema.safeParse(raw);
    return parsed.success ? parsed.data : raw;
  });
  const semesters = useMemo(() => (plan ? buildSemesters(plan.matricYear, plan.durationYears) : []), [plan]);
  if (plan === undefined) return { status: 'loading' };
  if (plan === null) return { status: 'empty' };
  return { status: 'ready', plan, semesters };
}

export function useAllPlans(): Plan[] | undefined {
  return useLiveQuery(() => db.plans.orderBy('updatedAt').reverse().toArray());
}

export function useMeta(key: 'lastExportAt' | 'backupReminderDismissedAt' | 'planView'): string | undefined {
  return useLiveQuery(async () => (await db.meta.get(key))?.value, [key]);
}
