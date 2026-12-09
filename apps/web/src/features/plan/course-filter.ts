import type { CourseList, CurriculumData } from '@plannerpromax/curriculum';
import { listCategory, resolveDegree } from '@plannerpromax/curriculum';
import type { Plan } from '@plannerpromax/domain';
import { searchModules, type ModuleSummary } from '@plannerpromax/nusmods';

/**
 * NUS General Education pillar codes. Checked against the bundled course catalogue and the NUSMods module list:
 * GEA1000 is Quantitative Reasoning with Data, GEI1001 Computational Reasoning, GEX1014 Logic,
 * GEC and GEN and GES hold the Cultures, Communities and Singapore Studies courses.
 */
export const GE_PREFIX: Record<string, string> = {
  'GE-DA': 'GEA',
  'GE-DL': 'GEI',
  'GE-CE': 'GEX',
  'GE-CC': 'GEC',
  'GE-SS': 'GES',
  'GE-CN': 'GEN',
};

export interface FilterContext {
  /** Degree family, for approved GE overlaps (for example CS1010 counts as Digital Literacy in computing). */
  family: string;
  overlaps: readonly { families: string[]; codes: string[]; category: string }[];
  /** Subject prefixes of the major's compulsory courses, for the soft major-elective filter. */
  majorPrefixes: string[];
  /** Official course lists from the degree's requirements (for example the SoC ID and CD lists). */
  lists?: CourseList[];
}

/** One way to fill a requirement: the category the course is tagged with, and which courses count. */
export interface CategoryFilter {
  category: string;
  label: string;
  /** Null when nothing narrows the choice. */
  test: ((code: string) => boolean) | null;
  /** Show matching courses before the student types. */
  browse: boolean;
  hint: string;
}

const subject = (code: string) => /^[A-Z]+/.exec(code)?.[0] ?? '';
export const levelOf = (code: string) => Number(/\d/.exec(code)?.[0] ?? '0');

/** Subject prefixes that make up a real share of the compulsory courses. Skips GE pillar codes. */
export function majorPrefixes(groups: readonly { codes: string[]; category?: string }[]): string[] {
  const counts = new Map<string, number>();
  let total = 0;
  for (const g of groups) {
    if (g.category && g.category !== 'CORE') continue;
    for (const c of g.codes) {
      const p = subject(c);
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

/** Filter context for a plan's degree, or null when the plan has no degree or the data is not loaded. */
export function filterContext(data: CurriculumData | null, plan: Plan): FilterContext | null {
  if (!data || !plan.degreeId) return null;
  const degree = resolveDegree(data, plan.degreeId, plan.matricYear);
  if (!degree) return null;
  return {
    family: degree.family,
    overlaps: data.guidance.overlaps ?? [],
    majorPrefixes: majorPrefixes(degree.requiredCourses),
    lists: degree.requirements.flatMap((r) => r.lists ?? []),
  };
}

export function categoryFilter(category: string, label: string, ctx: FilterContext | null): CategoryFilter {
  const geCode = GE_PREFIX[category];
  if (geCode) {
    const extra = new Set((ctx?.overlaps ?? []).filter((o) => o.category === category && o.families.includes(ctx!.family)).flatMap((o) => o.codes));
    return { category, label, test: (c) => new RegExp(`^${geCode}\\d`).test(c) || extra.has(c), browse: true, hint: `${geCode} courses` };
  }
  const list = ctx?.lists?.find((l) => l.category === category);
  if (list) {
    const lists = [list];
    return { category, label, test: (c) => listCategory(lists, c) === category, browse: true, hint: `Courses on the official ${category} list` };
  }
  if (category === 'UE') return { category, label, test: null, browse: false, hint: 'Any course not already in your plan' };
  if (category === 'PE' && ctx?.majorPrefixes.length) {
    const prefixes = ctx.majorPrefixes;
    return { category, label, test: (c) => prefixes.includes(subject(c)) && levelOf(c) >= 3, browse: true, hint: `${prefixes.join(', ')} courses at level 3000 and above` };
  }
  return { category, label, test: null, browse: false, hint: '' };
}

/**
 * The ways a requirement can be filled. A requirement can span categories (core and electives, or two interdisciplinary kinds);
 * core is left out when an elective category sits beside it, since compulsory courses have their own list.
 */
export function requirementFilters(categories: readonly string[], names: Record<string, string>, ctx: FilterContext | null): CategoryFilter[] {
  const cats = categories.length > 1 ? categories.filter((c) => c !== 'CORE') : [...categories];
  return cats.map((c) => categoryFilter(c, names[c] ?? c, ctx));
}

/** Courses to offer for a filter and query. Courses already in the plan are left out. */
export function filterModules(list: readonly ModuleSummary[], filter: CategoryFilter | null, query: string, inPlan: ReadonlySet<string>, limit = 30): ModuleSummary[] {
  const base = list.filter((m) => !inPlan.has(m.moduleCode) && (!filter?.test || filter.test(m.moduleCode)));
  if (query.trim()) return searchModules(base, query, { limit });
  if (filter?.browse) return [...base].sort((a, b) => a.moduleCode.localeCompare(b.moduleCode)).slice(0, limit);
  return [];
}
