import { FAILING_RESULTS, isPendingResult } from './grades';
import { resultSemester } from './lifecycle';
import type { Plan, PlanModule } from './schema';
import { semesterIndex, type Semester } from './semesters';

const sum = (mods: readonly PlanModule[]) => mods.reduce((n, m) => n + m.units, 0);

/** Units placed in one semester. Year-long modules count only their share. */
export function semesterUnits(plan: Plan, sem: string): number {
  return plan.modules.reduce((n, m) => n + (isRejected(m) ? 0 : m.split ? (m.split[sem] ?? 0) : m.sem === sem ? m.units : 0), 0);
}

/** Units that make up a semester's workload: winter exchange courses fall in the break, so they are left out. */
export const semesterLoad = (plan: Plan, sem: string): number => semesterUnits(plan, sem) - sum(plan.modules.filter((m) => m.winter && m.sem === sem && !isRejected(m)));

/** A module whose final result is a pass. */
export const isPassed = (m: PlanModule): boolean => m.final && !FAILING_RESULTS.has(m.grade);

/** A course failed or withdrawn from: it earned nothing, so it can be taken again. */
export const isFailed = (m: PlanModule): boolean => m.final && FAILING_RESULTS.has(m.grade);

/** An exchange mapping the faculty turned down, with no result recorded: it brings no NUS credit unless another host course is approved. */
export const isRejected = (m: PlanModule): boolean => m.exchange && m.mappingStatus === 'rejected' && !m.final;

/** A course that counts towards nothing: failed, withdrawn from, or a rejected mapping. */
export const earnsNothing = (m: PlanModule): boolean => isFailed(m) || isRejected(m);

/** An earlier failed attempt at a course the plan has again. NUS keeps both, and both count towards GPA. */
export const isOldAttempt = (plan: Pick<Plan, 'modules'>, m: PlanModule): boolean =>
  isFailed(m) && plan.modules.some((x) => x.id !== m.id && x.code === m.code && (!isFailed(x) || x.sem > m.sem));

/**
 * Done: a final passing result, or a module from an earlier semester with no result recorded
 * (history entered without grades is assumed passed).
 */
export function isDone(m: PlanModule, plan: Plan, semesters: readonly Semester[]): boolean {
  if (m.final) return isPassed(m);
  if (isPendingResult(m.grade) || isRejected(m)) return false;
  return semesterIndex(semesters, resultSemester(m, semesters)) < semesterIndex(semesters, plan.currentSem);
}

/** Units with a final passing result, plus earlier semesters' modules with no result recorded when semesters are given. */
export const completedUnits = (plan: Plan, semesters?: readonly Semester[]): number => sum(plan.modules.filter((m) => (semesters ? isDone(m, plan, semesters) : isPassed(m))));

/** Every unit in the plan that is not a recorded failure or a rejected mapping: completed plus assumed future passes. */
export const coveredUnits = (plan: Plan): number => sum(plan.modules.filter((m) => !earnsNothing(m)));

/** Units in the current semester that do not yet have a final result. */
export function inProgressUnits(plan: Plan, semesters: readonly Semester[]): number {
  const current = semesterIndex(semesters, plan.currentSem);
  return sum(plan.modules.filter((m) => !m.final && !isRejected(m) && semesterIndex(semesters, resultSemester(m, semesters)) === current));
}

/** The one set of unit buckets every page uses. They add up to `target` (or to the plan's units when there is no target). */
export interface UnitBreakdown {
  target: number | null;
  /** Passed, plus past internships and exchange spaces. */
  done: number;
  /** In the current semester, no result yet (courses and internships). */
  thisSem: number;
  /** Courses and internships in later semesters. */
  planned: number;
  /** Requirement spaces with no course named, whichever semester they sit in. A past one is not proof that anything was taken. */
  toPick: number;
  /** Units the degree needs that no course or space in the plan covers. */
  notPlaced: number;
}

export const UNIT_BUCKETS = [
  { key: 'done', label: 'Done' },
  { key: 'thisSem', label: 'This semester' },
  { key: 'planned', label: 'Planned' },
  { key: 'toPick', label: 'To pick' },
  { key: 'notPlaced', label: 'Not covered' },
] as const satisfies readonly { key: keyof Omit<UnitBreakdown, 'target'>; label: string }[];

/** A space for something the student told us about, an internship or exchange. Other spaces only say a requirement is still open. */
export const isDeclaredSpace = (s: Pick<Plan['slots'][number], 'kind'>): boolean => s.kind === 'internship' || s.kind === 'exchange';

/** A space for an internship that was failed: its credit was not earned. */
export const isFailedInternship = (plan: Plan, s: Plan['slots'][number]): boolean =>
  s.kind === 'internship' && plan.internships.some((i) => i.sem === s.sem && FAILING_RESULTS.has(i.grade ?? ''));

/** `skip`: ids of empty spaces the plan no longer needs (see requirementProgress); they count for nothing. */
export function unitBreakdown(plan: Plan, semesters: readonly Semester[], target: number | null, skip: ReadonlySet<string> = new Set()): UnitBreakdown {
  const moduleDone = completedUnits(plan, semesters);
  const moduleNow = inProgressUnits(plan, semesters);
  const covered = Math.max(moduleDone, coveredUnits(plan));
  const current = semesterIndex(semesters, plan.currentSem);
  const slotUnits = (pick: (s: Plan['slots'][number]) => boolean) =>
    plan.slots.filter((s) => !skip.has(s.id) && !isFailedInternship(plan, s) && pick(s)).reduce((n, s) => n + s.units, 0);
  // A space is only a suggestion until a course fills it, so it is still to pick, even one left in a past semester
  // (the plan shows that as "Not filled in"). Internships and past exchange were really done.
  const at = (s: Plan['slots'][number]) => (s.sem === null ? null : semesterIndex(semesters, s.sem));
  const past = (s: Plan['slots'][number]) => at(s) !== null && at(s)! < current;
  const pastSlots = slotUnits((s) => past(s) && isDeclaredSpace(s));
  const nowSlots = slotUnits((s) => at(s) === current && s.kind === 'internship');
  const internships = slotUnits((s) => at(s) !== null && at(s)! > current && s.kind === 'internship');
  const toPick = slotUnits((s) => (past(s) ? !isDeclaredSpace(s) : s.kind !== 'internship'));
  const done = moduleDone + pastSlots;
  const thisSem = moduleNow + nowSlots;
  const planned = Math.max(0, covered - moduleDone - moduleNow) + internships;
  const notPlaced = target === null ? 0 : Math.max(0, target - done - thisSem - planned - toPick);
  return { target, done, thisSem, planned, toPick, notPlaced };
}
