import { buildSemesters, FAILING_RESULTS, isDone, semesterIndex, type Plan, type PlanModule, type Slot } from '@plannerpromax/domain';
import { additionalParts, resolveDegree, type ResolvedDegree } from './resolve';
import { basketCount } from './slots';
import { listCategory, type CurriculumData, type ManualCheck, type Requirement, type Source } from './types';

/**
 * Degree progress for a plan: unit targets by category, compulsory courses, and each
 * second major or minor. "Done" means a final passing result; "planned" means placed in the plan.
 */

export type ItemStatus = 'done' | 'planned' | 'missing';

export interface UnitLine {
  id: string;
  name: string;
  target: number;
  done: number;
  planned: number;
  /** Elective spaces placed in a semester but not yet filled with a module. */
  toPick: number;
  /** Course-count rules not yet met, e.g. "Take at least 2 ID courses". One idea per entry. */
  issues: string[];
}

/** Checks a requirement's count rules against the courses that fill it. A course on an official list counts as that list's category. */
export function countIssues(r: Pick<Requirement, 'constraints' | 'lists' | 'units'>, mods: readonly Pick<PlanModule, 'code' | 'category' | 'units'>[]): string[] {
  const issues: string[] = [];
  // A minimum only matters once the units are filled; before that, the remaining picks can still meet it.
  const filled = sum(mods) >= (r.units ?? 0);
  const an = (c: string) => (/^[AEFHILMNORSX]/.test(c) ? 'an' : 'a');
  const catOf = (m: Pick<PlanModule, 'code' | 'category'>) => listCategory(r.lists, m.code) ?? m.category;
  for (const c of r.constraints ?? []) {
    const n = mods.filter((m) => c.categories.includes(catOf(m))).length;
    const label = c.categories.join('/');
    if (filled && c.minCount !== undefined && n < c.minCount) issues.push(`Take at least ${c.minCount} ${label} courses (${n} so far).`);
    if (c.maxCount !== undefined && n > c.maxCount) issues.push(`Only ${c.maxCount} ${label} course${c.maxCount === 1 ? '' : 's'} can count (${n} planned).`);
  }
  for (const m of mods) {
    const listed = listCategory(r.lists, m.code);
    if (listed && listed !== m.category) issues.push(`${m.code} is ${an(listed)} ${listed} course.`);
  }
  if (r.lists?.length) {
    for (const m of mods) if (!listCategory(r.lists, m.code)) issues.push(`${m.code} is not on the official list.`);
  }
  return issues;
}

export interface GroupLine {
  id: string;
  name: string;
  codes: string[];
  choose: number;
  status: ItemStatus;
  /** Codes from the group that are in the plan, done ones first. */
  matched: string[];
}

export interface BasketLine {
  name: string;
  detail: string;
  codes: string[];
  choose: number | null;
  matched: string[];
  status: ItemStatus;
}

export interface ProgrammeProgress {
  key: string;
  kind: string;
  name: string;
  units: number | null;
  doneUnits: number;
  plannedUnits: number;
  groups: GroupLine[];
  baskets: BasketLine[];
  notes: string[];
  sources: Source[];
}

export interface RequirementProgress {
  degree: ResolvedDegree;
  total: { target: number | null; done: number; planned: number; toPick: number };
  units: UnitLine[];
  compulsory: GroupLine[];
  parts: ProgrammeProgress[];
  manual: ManualCheck[];
}

const sum = (xs: readonly { units: number }[]) => xs.reduce((n, x) => n + x.units, 0);

function statusOf(matched: PlanModule[], need: number, done: (m: PlanModule) => boolean): ItemStatus {
  if (matched.filter(done).length >= need) return 'done';
  if (matched.length >= need) return 'planned';
  return 'missing';
}

function groupLine(byCode: Map<string, PlanModule>, g: { id: string; name: string; codes: string[]; choose?: number }, isPassed: (m: PlanModule) => boolean): GroupLine {
  const choose = g.choose ?? 1;
  const matched = g.codes.map((c) => byCode.get(c)).filter((m): m is PlanModule => !!m);
  matched.sort((a, b) => Number(isPassed(b)) - Number(isPassed(a)));
  return { id: g.id, name: g.name, codes: g.codes, choose, status: statusOf(matched, choose, isPassed), matched: matched.map((m) => m.code) };
}

export function requirementProgress(data: CurriculumData, plan: Plan): RequirementProgress | null {
  if (!plan.degreeId) return null;
  const degree = resolveDegree(data, plan.degreeId, plan.matricYear);
  if (!degree) return null;
  // A failed course fills nothing: it has to be retaken (or replaced), so it is not even planned.
  const modules = plan.modules.filter((m) => !(m.final && FAILING_RESULTS.has(m.grade)));
  const byCode = new Map(modules.map((m) => [m.code, m]));
  const semesters = buildSemesters(plan.matricYear, plan.durationYears);
  const isPassed = (m: PlanModule) => isDone(m, plan, semesters);
  // Spaces count wherever they sit, or with no semester: past ones were taken, internships are planned, the rest are to pick.
  const now = semesterIndex(semesters, plan.currentSem);
  const slotDone = (s: Slot) => s.sem !== null && semesterIndex(semesters, s.sem) >= 0 && semesterIndex(semesters, s.sem) < now;
  const doneSlots = plan.slots.filter(slotDone);
  const plannedSlots = plan.slots.filter((s) => !slotDone(s) && s.kind === 'internship');
  const pickSlots = plan.slots.filter((s) => !slotDone(s) && s.kind !== 'internship');
  const inReq = (cats: readonly string[]) => (s: Slot) => cats.includes(s.category);

  const units: UnitLine[] = degree.requirements
    .filter((r) => r.units)
    .map((r) => {
      const mods = modules.filter((m) => r.categories.includes(m.category));
      const doneMods = sum(mods.filter(isPassed));
      const done = doneMods + sum(doneSlots.filter(inReq(r.categories)));
      return {
        id: r.id,
        name: r.name,
        target: r.units!,
        done,
        planned: sum(mods) - doneMods + sum(plannedSlots.filter(inReq(r.categories))),
        toPick: sum(pickSlots.filter(inReq(r.categories))),
        issues: countIssues(r, mods),
      };
    });

  const doneMods = sum(modules.filter(isPassed));
  const done = doneMods + sum(doneSlots);
  const combination = plan.combination;
  const parts = combination
    ? additionalParts(
        data,
        { secondDegree: combination.secondDegree, secondMajors: combination.secondMajors, minors: combination.minors, totalUnits: combination.totalUnits },
        plan.matricYear,
      )
    : [];

  return {
    degree,
    total: {
      target: combination?.totalUnits ?? degree.totalUnits,
      done,
      planned: sum(modules) - doneMods + sum(plannedSlots),
      toPick: sum(pickSlots),
    },
    units,
    compulsory: degree.requiredCourses.map((g) => groupLine(byCode, g, isPassed)),
    parts: parts.map((p) => {
      const groups = p.required.map((g) => groupLine(byCode, g, isPassed));
      const baskets: BasketLine[] = p.baskets.map((b) => {
        const codes = b.codes ?? [];
        const choose = basketCount(b.detail);
        const matched = codes.map((c) => byCode.get(c)).filter((m): m is PlanModule => !!m);
        return { name: b.name, detail: b.detail ?? '', codes, choose, matched: matched.map((m) => m.code), status: statusOf(matched, choose ?? 1, isPassed) };
      });
      const codes = new Set([...p.required.flatMap((g) => g.codes), ...p.baskets.flatMap((b) => b.codes ?? [])]);
      const mods = modules.filter((m) => codes.has(m.code) || m.programmes.some((x) => x.includes(p.name)));
      const doneUnits = sum(mods.filter(isPassed));
      return { key: p.key, kind: p.kind, name: p.name, units: p.units, doneUnits, plannedUnits: sum(mods) - doneUnits, groups, baskets, notes: p.notes, sources: p.sources };
    }),
    manual: degree.manualChecks,
  };
}
