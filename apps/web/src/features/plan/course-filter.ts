import type { CourseList, CurriculumData } from '@plannerpromax/curriculum';
import { electiveCategoryOf, listCategory, majorPrefixes, residentialPillarCategory, resolveDegree } from '@plannerpromax/curriculum';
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
  cohort?: number;
  categories?: Record<string, string>;
  overlaps: readonly { families: string[]; codes: string[]; category: string }[];
  /** Subject prefixes of the major's electives (researched, else those of its compulsory courses), for the soft major-elective filter. */
  majorPrefixes: string[];
  /** Courses the research lists as major electives outside those prefixes. */
  majorCodes?: string[];
  /** The category major electives are counted in: PE where the degree tracks them apart, else CORE. */
  electiveCategory?: string;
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

/** Filter context for a plan's degree, or null when the plan has no degree or the data is not loaded. */
export function filterContext(data: CurriculumData | null, plan: Plan): FilterContext | null {
  if (!data || !plan.degreeId) return null;
  const degree = resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination?.nusCollege);
  if (!degree) return null;
  return {
    family: degree.family,
    cohort: degree.requestedCohort,
    categories: degree.categories,
    overlaps: data.guidance.overlaps ?? [],
    majorPrefixes: degree.majorElectives.length ? degree.majorElectives.flatMap((l) => l.prefixes ?? []) : majorPrefixes(degree.requiredCourses),
    majorCodes: degree.majorElectives.flatMap((l) => l.codes),
    electiveCategory: electiveCategoryOf(degree.categories),
    lists: degree.requirements.flatMap((r) => r.lists ?? []),
  };
}

export function categoryFilter(category: string, label: string, ctx: FilterContext | null): CategoryFilter {
  const geCode = GE_PREFIX[category];
  if (geCode) {
    const extra = new Set((ctx?.overlaps ?? []).filter((o) => o.category === category && o.families.includes(ctx!.family)).flatMap((o) => o.codes));
    return {
      category,
      label,
      test: (c) =>
        new RegExp(`^${geCode}\\d`).test(c) ||
        extra.has(c) ||
        (!!ctx && residentialPillarCategory({ family: ctx.family, categories: ctx.categories ?? { [category]: label }, requestedCohort: ctx.cohort ?? 2023 }, c) === category),
      browse: true,
      hint: `${geCode} courses`,
    };
  }
  const list = ctx?.lists?.find((l) => l.category === category);
  if (list) {
    const lists = [list];
    return { category, label, test: (c) => listCategory(lists, c) === category, browse: true, hint: `Courses on the official ${category} list` };
  }
  if (category === 'UE') return { category, label, test: null, browse: false, hint: 'Any course not already in your plan' };
  if (category === (ctx?.electiveCategory ?? 'PE') && ctx?.majorPrefixes.length) {
    const prefixes = ctx.majorPrefixes;
    const codes = new Set(ctx.majorCodes ?? []);
    const minLevel = category === 'PE' ? 3 : 2;
    return {
      category,
      label,
      // Computing programme electives start at level 3000; other majors also count level-2000 electives.
      test: (c) => codes.has(c) || (prefixes.includes(subject(c)) && levelOf(c) >= minLevel),
      browse: true,
      hint: `${prefixes.join(', ')} courses at level ${minLevel}000 and above`,
    };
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

/**
 * Courses to show before the student types, so they can pick one they don't know by name.
 * A requirement with its own course list (a GE pillar, the ID list, major electives) shows that list.
 * Otherwise: the courses still open in the plan's requirements and the degree's compulsory courses not yet taken,
 * for the chosen requirement, or all of them under "Suggest for me". Any course (UE) has nothing to suggest.
 */
export function browseModules(list: readonly ModuleSummary[], data: CurriculumData | null, plan: Plan, category: string, inPlan: ReadonlySet<string>, limit = 80): ModuleSummary[] {
  if (!data || category === 'UE') return [];
  if (category) {
    const f = categoryFilter(category, category, filterContext(data, plan));
    if (f.browse) return filterModules(list, f, '', inPlan, limit);
  }
  const degree = plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination?.nusCollege) : null;
  const codes = new Set([
    ...plan.slots.filter((s) => s.codes.length && (!category || s.category === category)).flatMap((s) => s.codes),
    ...(degree?.requiredCourses ?? []).filter((g) => (!category || g.category === category) && !g.codes.some((c) => inPlan.has(c))).flatMap((g) => g.codes),
  ]);
  const byCode = new Map(list.map((m) => [m.moduleCode, m]));
  return [...codes]
    .filter((c) => !inPlan.has(c))
    .flatMap((c) => byCode.get(c) ?? [])
    .sort((a, b) => a.moduleCode.localeCompare(b.moduleCode))
    .slice(0, limit);
}
