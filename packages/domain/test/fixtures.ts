import { buildSemesters, emptyPlan, newModule, type Plan, type PlanModule } from '../src';

let n = 0;
export const mod = (init: Partial<PlanModule> & Pick<PlanModule, 'code' | 'sem'>): PlanModule =>
  newModule({ id: `m${++n}`, ...init });

export function plan(init: Partial<Plan> = {}): Plan {
  return emptyPlan({ id: 'p1', name: 'Test plan', matricYear: 2025, currentSem: 'Y2S1', ...init });
}

export const sems = (matricYear = 2025, years = 4) => buildSemesters(matricYear, years);
