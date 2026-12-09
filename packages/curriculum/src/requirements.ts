import { buildSemesters, isDone, type Plan, type PlanModule } from '@plannerpromax/domain';
import { additionalParts, resolveDegree, type ResolvedDegree } from './resolve';
import { basketCount } from './slots';
import type { CurriculumData, ManualCheck, Source } from './types';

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
  const byCode = new Map(plan.modules.map((m) => [m.code, m]));
  const semesters = buildSemesters(plan.matricYear, plan.durationYears);
  const isPassed = (m: PlanModule) => isDone(m, plan, semesters);
  const placedSlots = plan.slots.filter((s) => s.sem !== null);

  const units: UnitLine[] = degree.requirements
    .filter((r) => r.units)
    .map((r) => {
      const mods = plan.modules.filter((m) => r.categories.includes(m.category));
      const done = sum(mods.filter(isPassed));
      return {
        id: r.id,
        name: r.name,
        target: r.units!,
        done,
        planned: sum(mods) - done,
        toPick: sum(placedSlots.filter((s) => r.categories.includes(s.category))),
      };
    });

  const done = sum(plan.modules.filter(isPassed));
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
      planned: sum(plan.modules) - done,
      toPick: sum(placedSlots),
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
      const mods = plan.modules.filter((m) => codes.has(m.code) || m.programmes.some((x) => x.includes(p.name)));
      const doneUnits = sum(mods.filter(isPassed));
      return { key: p.key, kind: p.kind, name: p.name, units: p.units, doneUnits, plannedUnits: sum(mods) - doneUnits, groups, baskets, notes: p.notes, sources: p.sources };
    }),
    manual: degree.manualChecks,
  };
}
