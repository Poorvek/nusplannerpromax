import type { PlanModule } from './schema';
import { semesterIndex, type Semester } from './semesters';

/** Whether a module occupies a semester, including year-long modules split across semesters. */
export const activeInSemester = (m: PlanModule, sem: string): boolean =>
  m.sem === sem || Object.hasOwn(m.split ?? {}, sem);

/** The semester whose result counts: the last semester a year-long module runs in. */
export function resultSemester(m: PlanModule, semesters: readonly Semester[]): string {
  const candidates = [m.sem, ...Object.keys(m.split ?? {})].filter((s) => semesterIndex(semesters, s) >= 0);
  candidates.sort((a, b) => semesterIndex(semesters, b) - semesterIndex(semesters, a));
  return candidates[0] ?? m.sem;
}
