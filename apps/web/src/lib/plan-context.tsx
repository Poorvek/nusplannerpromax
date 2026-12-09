import type { Plan, Semester } from '@plannerpromax/domain';
import { createContext, useContext } from 'react';

export interface PlanContextValue {
  plan: Plan;
  semesters: Semester[];
}

export const PlanContext = createContext<PlanContextValue | null>(null);

/** For screens under the app shell, which only renders them once a plan exists. */
export function usePlan(): PlanContextValue {
  const value = useContext(PlanContext);
  if (!value) throw new Error('usePlan must be used inside the app shell.');
  return value;
}
