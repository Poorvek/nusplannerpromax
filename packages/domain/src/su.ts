import { gpaTrend } from './gpa';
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
 * NUS's default S/U eligibility when NUSMods does not say: every Level 1000 course, and Level 2000 courses
 * with no NUS course as a prerequisite. Faculties may stipulate otherwise.
 */
export function suAllowedByLevel(code: string, hasPrereqs: boolean): boolean {
  const level = /\d/.exec(code)?.[0];
  return level === '1' || (level === '2' && !hasPrereqs);
}

/** English placement courses and tests: not NUS prerequisites for S/U, as NUSMods' own flags show (ES2002 needs ES1000 and allows S/U). */
const ENGLISH = /^ES1(000|103)\b/;
/** Whether a prerequisite tree asks for an NUS course, rather than only a cohort, a programme or English placement. */
function needsCourse(tree: unknown): boolean {
  if (typeof tree === 'string') return !ENGLISH.test(tree);
  if (Array.isArray(tree)) return tree.some(needsCourse);
  if (!tree || typeof tree !== 'object') return false;
  const { and, or, nOf } = tree as { and?: unknown; or?: unknown; nOf?: [number, unknown] };
  return needsCourse(and) || needsCourse(or) || needsCourse(nOf?.[1]);
}

/** Whether a course can be S/U'd: NUSMods' answer when it gives one, else NUS's default by level. */
export function suAllowed(code: string, facts?: { su?: boolean; prereqTree?: unknown }): boolean {
  return facts?.su ?? suAllowedByLevel(code, needsCourse(facts?.prereqTree));
}

/**
 * The S/U choices that raise projected GPA most within the allowance left. Each S/U exercise covers courses
 * completed in the current academic year, results already out included, and courses still to come; earlier
 * academic years are settled. A grade (or target) of D or better is needed for an S, and it must sit below
 * the GPA to help. `eligible` says whether a course can be S/U'd at all.
 */
export function suggestSu(plan: Plan, semesters: readonly Semester[], eligible: (m: PlanModule) => boolean): SuSuggestion {
  const projected = (p: Plan) => gpaTrend(p, semesters).at(-1)?.cumulative ?? null;
  const before = projected(plan);
  const usage = suUsage(plan, semesters);
  let expiring = usage.projectedExpiring;
  let flexible = Math.max(0, usage.projectedFlexible);
  const gp = (m: PlanModule) => gradePoint(m.final ? m.grade : m.predicted) ?? -1;
  const year = studyYear(plan.currentSem);
  const open = (m: PlanModule) => studyYear(resultSemester(m, semesters)) >= year;
  const targeted = plan.modules.filter((m) => m.grading === 'G' && !m.su && !m.exchange && gp(m) >= 1 && open(m));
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
