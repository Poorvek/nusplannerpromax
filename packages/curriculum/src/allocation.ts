import type { Plan } from '@plannerpromax/domain';
import { requiredCategory, resolveDegree, type ResolvedDegree } from './resolve';
import { listCategory, type CurriculumData } from './types';

/** Suggest a primary allocation from the selected curriculum, without changing saved choices. */
export function suggestedCategory(data: CurriculumData | null, plan: Plan, code: string): string {
  const degree = data && plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear) : null;
  return suggestedCategoryForDegree(data, degree, code);
}

/** Share category suggestions between setup generation and later course additions. */
export function suggestedCategoryForDegree(data: CurriculumData | null, degree: ResolvedDegree | null, code: string): string {
  if (!data || !degree) return 'UE';
  const required = requiredCategory(data, degree, code).category;
  if (required) return required;
  const listed = listCategory(degree.requirements.flatMap((r) => r.lists ?? []), code);
  if (listed && degree.categories[listed]) return listed;
  const pillar = { GEA: 'GE-DA', GEI: 'GE-DL', GEX: 'GE-CE', GEC: 'GE-CC', GES: 'GE-SS', GEN: 'GE-CN' }[code.slice(0, 3)];
  return pillar && degree.categories[pillar] ? pillar : 'UE';
}

/** Preserve custom categories from older plans alongside the current degree's choices. */
export function allocationCategories(data: CurriculumData | null, plan: Plan): Record<string, string> {
  const degree = data && plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear) : null;
  return { ...Object.fromEntries(plan.modules.map((m) => [m.category, m.category])), ...degree?.categories, UE: 'Unrestricted electives' };
}
