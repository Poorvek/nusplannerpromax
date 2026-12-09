import { requirementProgress } from '@plannerpromax/curriculum';
import type { Plan } from '@plannerpromax/domain';
import { useContext } from 'react';
import { useCurriculum } from '@/lib/curriculum';
import { PlanContext } from '@/lib/plan-context';

const EMPTY: ReadonlySet<string> = new Set();
// Saved plans are replaced, never changed in place, so one answer per plan object is enough.
const cache = new WeakMap<Plan, ReadonlySet<string>>();

/** Empty spaces the current plan's courses already make unnecessary. */
export function useUnneededSlots(): ReadonlySet<string> {
  const plan = useContext(PlanContext)?.plan;
  const curriculum = useCurriculum();
  if (!plan || curriculum.status !== 'ready') return EMPTY;
  let ids = cache.get(plan);
  if (!ids) {
    ids = new Set(requirementProgress(curriculum.data, plan)?.unneeded);
    cache.set(plan, ids);
  }
  return ids;
}
