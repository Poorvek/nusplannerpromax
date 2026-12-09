import { gradePoint } from './grades';
import { resultSemester } from './lifecycle';
import type { Plan, PlanModule } from './schema';
import { semesterIndex, type Semester } from './semesters';

export type GpaMode = 'current' | 'projected';

export interface GpaResult {
  gpa: number | null;
  units: number;
  points: number;
}

/**
 * Grade that counts for a module in a mode, or undefined when it carries no grade point.
 * Current GPA uses final results only. Projected GPA adds target grades for unfinished modules.
 */
function countedGrade(m: PlanModule, mode: GpaMode): number | undefined {
  if (m.grading !== 'G' || m.su) return undefined;
  if (m.final) return gradePoint(m.grade);
  return mode === 'projected' ? gradePoint(m.predicted) : undefined;
}

function accumulate(mods: Iterable<PlanModule>, mode: GpaMode): GpaResult {
  let points = 0;
  let units = 0;
  for (const m of mods) {
    const gp = countedGrade(m, mode);
    if (gp === undefined) continue;
    points += gp * m.units;
    units += m.units;
  }
  return { gpa: units ? points / units : null, units, points };
}

/** Internships with a letter grade count like a graded course; CS/CU and ungraded ones carry no grade point. */
function gradedInternships(plan: Plan): PlanModule[] {
  return plan.internships
    .filter((i) => i.grade && gradePoint(i.grade) !== undefined)
    .map((i) => {
      const units = plan.slots.filter((x) => x.kind === 'internship' && x.sem === i.sem).reduce((n, x) => n + x.units, 0);
      return { sem: i.sem, units, grade: i.grade, final: true, grading: 'G', su: false, predicted: '' } as unknown as PlanModule;
    });
}

const withInternships = (plan: Plan) => [...plan.modules, ...gradedInternships(plan)];

/** Cumulative GPA up to and including the current semester. */
export function cumulativeGpa(plan: Plan, semesters: readonly Semester[], mode: GpaMode): GpaResult {
  const current = semesterIndex(semesters, plan.currentSem);
  return accumulate(
    withInternships(plan).filter((m) => semesterIndex(semesters, resultSemester(m, semesters)) <= current),
    mode,
  );
}

/** GPA for one semester's results. Future semesters have no GPA yet. */
export function semesterGpa(plan: Plan, semesters: readonly Semester[], sem: string, mode: GpaMode): number | null {
  if (semesterIndex(semesters, sem) > semesterIndex(semesters, plan.currentSem)) return null;
  return accumulate(
    withInternships(plan).filter((m) => resultSemester(m, semesters) === sem),
    mode,
  ).gpa;
}

/**
 * Average grade point needed over the remaining graded units to reach a target GPA.
 * Returns null when no graded units remain; a value above 5 means the target is out of reach.
 */
export function requiredAverage(current: GpaResult, targetGpa: number, remainingGradedUnits: number): number | null {
  if (remainingGradedUnits <= 0) return null;
  return (targetGpa * (current.units + remainingGradedUnits) - current.points) / remainingGradedUnits;
}

export interface GpaPoint {
  sem: string;
  label: string;
  /** This semester's GPA. */
  semester: number;
  /** Cumulative GPA after this semester. */
  cumulative: number;
  /** True when it uses target grades: a later semester, or the current one before results are out. */
  projected: boolean;
}

/**
 * Index of the earliest semester whose target grades still count: the last regular semester before the
 * current one, since its results (and S/U choices) come out after the next semester starts.
 */
export function openFromIndex(plan: Plan, semesters: readonly Semester[]): number {
  const now = semesterIndex(semesters, plan.currentSem);
  return [...semesters].reverse().find((s) => s.index < now && s.type !== 3)?.index ?? now;
}

/**
 * GPA by semester for a chart: results so far, then target grades ahead.
 * Semesters with nothing graded (S/U, CS/CU, exchange, no target) are skipped.
 */
export function gpaTrend(plan: Plan, semesters: readonly Semester[]): GpaPoint[] {
  const now = semesterIndex(semesters, plan.currentSem);
  const from = openFromIndex(plan, semesters);
  const mods = withInternships(plan);
  const out: GpaPoint[] = [];
  let points = 0;
  let units = 0;
  for (const s of semesters) {
    const here = mods.filter((m) => resultSemester(m, semesters) === s.id);
    const actual = accumulate(here, 'current');
    const withTargets = accumulate(here, 'projected');
    // Older semesters show results only. The current one shows results once any are in, else targets.
    // Last semester shows results, plus targets for courses whose results are not in yet.
    const projected = s.index > now || (s.index === now && actual.units === 0) || (s.index >= from && s.index < now && withTargets.units > actual.units);
    const r = projected ? withTargets : actual;
    if (r.gpa === null) continue;
    points += r.points;
    units += r.units;
    out.push({ sem: s.id, label: s.label, semester: r.gpa, cumulative: points / units, projected });
  }
  return out;
}
