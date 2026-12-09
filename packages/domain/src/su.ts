import { resultSemester } from './lifecycle';
import type { Plan } from './schema';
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
