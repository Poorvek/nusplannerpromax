import { FAILING_RESULTS } from './grades';
import { resultSemester } from './lifecycle';
import type { Plan, PlanModule } from './schema';
import { semesterIndex, type Semester } from './semesters';

const sum = (mods: readonly PlanModule[]) => mods.reduce((n, m) => n + m.units, 0);

/** Units placed in one semester. Year-long modules count only their share. */
export function semesterUnits(plan: Plan, sem: string): number {
  return plan.modules.reduce((n, m) => n + (m.split ? (m.split[sem] ?? 0) : m.sem === sem ? m.units : 0), 0);
}

/** A module whose final result is a pass. */
export const isPassed = (m: PlanModule): boolean => m.final && !FAILING_RESULTS.has(m.grade);

/**
 * Done: a final passing result, or a module from an earlier semester with no result recorded
 * (history entered without grades is assumed passed).
 */
export function isDone(m: PlanModule, plan: Plan, semesters: readonly Semester[]): boolean {
  if (m.final) return isPassed(m);
  return semesterIndex(semesters, resultSemester(m, semesters)) < semesterIndex(semesters, plan.currentSem);
}

/** Units with a final passing result, plus earlier semesters' modules with no result recorded when semesters are given. */
export const completedUnits = (plan: Plan, semesters?: readonly Semester[]): number => sum(plan.modules.filter((m) => (semesters ? isDone(m, plan, semesters) : isPassed(m))));

/** Every unit in the plan that is not a recorded failure: completed plus assumed future passes. */
export const coveredUnits = (plan: Plan): number => sum(plan.modules.filter((m) => !(m.final && FAILING_RESULTS.has(m.grade))));

/** Units in the current semester that do not yet have a final result. */
export function inProgressUnits(plan: Plan, semesters: readonly Semester[]): number {
  const current = semesterIndex(semesters, plan.currentSem);
  return sum(plan.modules.filter((m) => !m.final && semesterIndex(semesters, resultSemester(m, semesters)) === current));
}

export interface UnitProgress {
  target: number | null;
  completed: number;
  inProgress: number;
  planned: number;
  remaining: number | null;
}

/** The progress bar on Overview: completed, this semester, later, and what is still unplanned. */
export function unitProgress(plan: Plan, semesters: readonly Semester[], target: number | null): UnitProgress {
  const completed = completedUnits(plan, semesters);
  const inProgress = inProgressUnits(plan, semesters);
  const covered = Math.max(completed, coveredUnits(plan));
  const planned = Math.max(0, covered - completed - inProgress);
  return {
    target,
    completed,
    inProgress,
    planned,
    remaining: target === null ? null : Math.max(0, target - covered),
  };
}
