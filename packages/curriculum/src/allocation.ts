import { residentialPillarCategory } from './residential-college';
import { earnsNothing, type Plan } from '@plannerpromax/domain';
import { electiveCategoryOf, requiredCategory, resolveDegree, type ResolvedDegree } from './resolve';
import { listCategory, type CurriculumData } from './types';

/** Suggest a primary allocation from the selected curriculum, without changing saved choices. */
export function suggestedCategory(data: CurriculumData | null, plan: Plan, code: string): string {
  const degree = data && plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination) : null;
  return suggestedCategoryForDegree(data, degree, code);
}

/** Share category suggestions between setup generation and later course additions. */
export function suggestedCategoryForDegree(data: CurriculumData | null, degree: ResolvedDegree | null, code: string): string {
  if (!data || !degree) return 'UE';
  const utcpListed =
    degree.utcp &&
    listCategory(
      degree.requirements.filter((r) => r.id.startsWith('utcp-')).flatMap((r) => r.lists ?? []),
      code,
    );
  if (utcpListed) return utcpListed;
  const required = requiredCategory(data, degree, code).category;
  if (required) return required;
  const listed = listCategory(
    degree.requirements.flatMap((r) => r.lists ?? []),
    code,
  );
  if (listed && degree.categories[listed]) return listed;
  const elective = majorElectiveCategory(degree, code);
  if (elective) return elective;
  const residential = residentialPillarCategory(degree, code);
  if (residential) return residential;
  const pillar = { GEA: 'GE-DA', GEI: 'GE-DL', GEX: 'GE-CE', GEC: 'GE-CC', GES: 'GE-SS', GEN: 'GE-CN' }[code.slice(0, 3)];
  return pillar && degree.categories[pillar] ? pillar : 'UE';
}

/** Preserve custom categories from older plans alongside the current degree's choices. */
export function allocationCategories(data: CurriculumData | null, plan: Plan): Record<string, string> {
  const degree = data && plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination) : null;
  return { ...Object.fromEntries(plan.modules.map((m) => [m.category, m.category])), ...degree?.categories, UE: 'Unrestricted electives' };
}

/**
 * Categories for courses already taken, in order. A course keeps a category it was given; otherwise it counts for
 * the requirement it naturally fits (a GE pillar by prefix, an ID or CD list, a major elective) while that still
 * needs units, and as an unrestricted elective after that.
 */
export function categoriesInOrder(data: CurriculumData, degree: ResolvedDegree, items: readonly { code: string; units: number; category?: string }[]): string[] {
  const counted: { category: string; units: number }[] = [];
  return items.map((h) => {
    let category = h.category || suggestedCategoryForDegree(data, degree, h.code);
    if (!h.category && !requirementHasRoom(degree, counted, category)) category = 'UE';
    counted.push({ category, units: h.units });
    return category;
  });
}

/** Whether one more course of this category still counts towards its requirement: units left, and count limits such as "at most 1 CD course". */
export function requirementHasRoom(degree: ResolvedDegree, counted: readonly { category: string; units: number }[], category: string): boolean {
  const req = degree.requirements.find((r) => r.units && r.categories.includes(category));
  if (!req) return true;
  const inReq = counted.filter((c) => req.categories.includes(c.category));
  if (inReq.reduce((n, c) => n + c.units, 0) >= req.units!) return false;
  return !(req.constraints ?? []).some(
    (c) => c.maxCount !== undefined && c.categories.includes(category) && inReq.filter((x) => c.categories.includes(x.category)).length >= c.maxCount,
  );
}

/**
 * The category for a course placed in an unrestricted elective space.
 * A GE course still clears its pillar while the pillar needs units; past that it is an unrestricted elective.
 */
export function categoryInElectiveSpace(data: CurriculumData | null, plan: Plan, code: string): string {
  const natural = suggestedCategory(data, plan, code);
  const degree = data && plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination) : null;
  const req = degree?.requirements.find((r) => r.units && r.categories.includes(natural));
  if (!req) return natural;
  const have = plan.modules.filter((m) => req.categories.includes(m.category) && m.code !== code && !earnsNothing(m)).reduce((n, m) => n + m.units, 0);
  return have < req.units! ? natural : 'UE';
}

const subjectOf = (code: string) => /^[A-Z]+/.exec(code)?.[0] ?? '';

/** Subject prefixes that make up a real share of the compulsory courses. Skips GE pillar codes. */
export function majorPrefixes(groups: readonly { codes: string[]; category?: string }[]): string[] {
  const counts = new Map<string, number>();
  let total = 0;
  for (const g of groups) {
    if (g.category && g.category !== 'CORE') continue;
    for (const c of g.codes) {
      const p = subjectOf(c);
      if (!p || /^GE[A-Z]?$/.test(p)) continue;
      counts.set(p, (counts.get(p) ?? 0) + 1);
      total++;
    }
  }
  return [...counts]
    .filter(([, n]) => n / total >= 0.25)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([p]) => p);
}

/**
 * The category a course counts for as a major elective, or null.
 * Uses the programme's researched elective list when there is one; otherwise a course in the major's own subject counts.
 */
export function majorElectiveCategory(degree: ResolvedDegree, code: string): string | null {
  if (degree.majorElectives?.length || degree.majorElectivesKnown) return listCategory(degree.majorElectives ?? [], code);
  const target = electiveCategoryOf(degree.categories);
  if (target === 'UE') return null;
  return majorPrefixes(degree.requiredCourses).includes(subjectOf(code)) ? target : null;
}
