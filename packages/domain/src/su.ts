import { gpaTrend, openFromIndex } from './gpa';
import { gradePoint } from './grades';
import { resultSemester } from './lifecycle';
import type { Plan, PlanModule } from './schema';
import { semesterIndex, studyYear, type Semester } from './semesters';

/** Early-study window in years: 1 year for 2023 and 2024 entrants, 2 years from 2025. */
export const defaultSuWindowYears = (matricYear: number): number => (matricYear >= 2025 ? 2 : 1);

export interface SuUsage {
  windowYears: number;
  inWindow: boolean;
  /** Units only usable within the early-study window. */
  expiringCap: number;
  /** Units usable in any year. */
  flexibleCap: number;
  used: number;
  usedEarly: number;
  usedLate: number;
  planned: number;
  expiringLeft: number;
  flexibleLeft: number;
  available: number;
  projectedExpiring: number;
  projectedFlexible: number;
  overdrawn: boolean;
}

/**
 * S/U allowance. Total units include the flexible pool (normally 32 = 20 expiring + 12 flexible).
 * Expiring units are spent first and lapse after the early window; the flexible pool is shared across all years.
 * Exercised means a final S or U result (or S/U on a final graded module). Selections on unfinished modules are planned.
 */
export function suUsage(plan: Plan, semesters: readonly Semester[], windowYears = defaultSuWindowYears(plan.matricYear)): SuUsage {
  const inWindow = studyYear(plan.currentSem) <= windowYears;
  const flexibleCap = Math.min(plan.suTotal, plan.suCarryCap);
  const expiringCap = plan.suTotal - flexibleCap;
  const current = semesterIndex(semesters, plan.currentSem);
  let early = 0;
  let late = 0;
  let plannedEarly = 0;
  let plannedLate = 0;
  for (const m of plan.modules) {
    if (m.grading !== 'G') continue;
    if (!(m.su || (m.final && (m.grade === 'S' || m.grade === 'U')))) continue;
    const resultSem = resultSemester(m, semesters);
    const isEarly = studyYear(resultSem) <= windowYears;
    const exercised = m.final && semesterIndex(semesters, resultSem) <= current;
    if (exercised) {
      if (isEarly) early += m.units;
      else late += m.units;
    } else if (isEarly) plannedEarly += m.units;
    else plannedLate += m.units;
  }
  const pools = (e: number, l: number) => ({
    expiring: inWindow ? Math.max(0, expiringCap - e) : 0,
    flexible: flexibleCap - Math.max(0, e - expiringCap) - l,
  });
  const actual = pools(early, late);
  const projected = pools(early + plannedEarly, late + plannedLate);
  return {
    windowYears,
    inWindow,
    expiringCap,
    flexibleCap,
    used: early + late,
    usedEarly: early,
    usedLate: late,
    planned: plannedEarly + plannedLate,
    expiringLeft: actual.expiring,
    flexibleLeft: actual.flexible,
    available: actual.expiring + actual.flexible,
    projectedExpiring: projected.expiring,
    projectedFlexible: projected.flexible,
    overdrawn: projected.flexible < 0 || (!inWindow && early + plannedEarly > plan.suTotal),
  };
}

export interface SuSuggestion {
  /** Courses to S/U, lowest target grade first. */
  picks: PlanModule[];
  /** Projected GPA at graduation now, and with the picks S/U'd. */
  before: number | null;
  after: number | null;
  /** Courses still open to S/U that have a target grade, and how many of those allow S/U. */
  targeted: number;
  eligible: number;
}

/**
 * The S/U choices that raise projected GPA most within the allowance left. Only unfinished graded courses
 * with a target of D or better qualify (an S needs at least a D), and only when that grade is below the GPA.
 * `eligible` says whether a course can be S/U'd at all.
 */
export function suggestSu(plan: Plan, semesters: readonly Semester[], eligible: (m: PlanModule) => boolean): SuSuggestion {
  const projected = (p: Plan) => gpaTrend(p, semesters).at(-1)?.cumulative ?? null;
  const before = projected(plan);
  const usage = suUsage(plan, semesters);
  let expiring = usage.projectedExpiring;
  let flexible = Math.max(0, usage.projectedFlexible);
  const gp = (m: PlanModule) => gradePoint(m.predicted) ?? -1;
  // Last semester stays open until its results are in; earlier ones are settled.
  const from = openFromIndex(plan, semesters);
  const open = (m: PlanModule) => semesterIndex(semesters, resultSemester(m, semesters)) >= from;
  const targeted = plan.modules.filter((m) => m.grading === 'G' && !m.su && !m.final && !m.exchange && gp(m) >= 1 && open(m));
  const candidates = targeted.filter((m) => eligible(m)).sort((a, b) => gp(a) - gp(b) || b.units - a.units);
  const draft = structuredClone(plan);
  const picks: PlanModule[] = [];
  let after = before;
  for (const m of candidates) {
    if (after === null || gp(m) >= after) break;
    const early = usage.inWindow && studyYear(resultSemester(m, semesters)) <= usage.windowYears;
    const fromExpiring = early ? Math.min(expiring, m.units) : 0;
    if (flexible < m.units - fromExpiring) continue;
    const d = draft.modules.find((x) => x.id === m.id)!;
    d.su = true;
    const next = projected(draft);
    // Keep only picks that move the projection; a course it does not count yet gains nothing.
    if (next === null || next <= after) {
      d.su = false;
      continue;
    }
    expiring -= fromExpiring;
    flexible -= m.units - fromExpiring;
    picks.push(m);
    after = next;
  }
  return { picks, before, after, targeted: targeted.length, eligible: candidates.length };
}
