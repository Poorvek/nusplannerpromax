import type { Plan, Semester } from '@plannerpromax/domain';
import type { ModuleSummary } from '@plannerpromax/nusmods';
import { academicCalendar, semesterCalendar, type AcademicCalendar } from '@/lib/academic-calendar';
import { levelOf, type CategoryFilter } from '../plan/course-filter';

/** The semester whose CourseReg is open now, from its first round to its last, or null when it is exchange or an internship. */
export function registeringSem(plan: Plan, semesters: readonly Semester[], now: Date, calendar: AcademicCalendar = academicCalendar): Semester | null {
  const time = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 16); // Singapore time, as the rounds are written
  const sem = semesters.find((s) => {
    const rounds = semesterCalendar(s, calendar)?.courseReg ?? [];
    return rounds.some((r) => r.start <= time) && rounds.some((r) => time <= r.end);
  });
  if (!sem || plan.exchangeSems.includes(sem.id) || plan.internships.some((i) => i.sem === sem.id)) return null;
  return sem;
}

export interface PoolInput {
  code: string;
  /** Swaps the student already has for this pick, and the other courses of its compulsory choice group. */
  alternatives: readonly string[];
  groupCodes: readonly string[];
  /** Filter for the course's category. Only pillar and major-elective filters give backups; "any course" has nothing to suggest. */
  filter: CategoryFilter | null;
  list: readonly ModuleSummary[] | null;
  semType: number;
  inPlan: ReadonlySet<string>;
  limit?: number;
}

/**
 * Courses worth checking as a backup: same requirement, offered in the semester, not already planned.
 * Listed courses are kept only when the semester list says they run; a course the list does not know is dropped.
 * Prerequisites are checked afterwards, one course at a time, by the caller.
 */
export function backupPool({ code, alternatives, groupCodes, filter, list, semType, inPlan, limit = 8 }: PoolInput): string[] {
  const offered = (c: string) => {
    const m = list?.find((x) => x.moduleCode === c);
    return m ? m.semesters.includes(semType) : !list;
  };
  const free = (c: string) => c !== code && !inPlan.has(c);
  const named = [...new Set([...alternatives, ...groupCodes])].filter(free).filter(offered);
  if (named.length) return named.slice(0, limit);
  if (!filter?.browse || !filter.test || !list) return [];
  const level = levelOf(code);
  return list
    .filter((m) => free(m.moduleCode) && m.semesters.includes(semType) && filter.test!(m.moduleCode))
    .sort((a, b) => Math.abs(levelOf(a.moduleCode) - level) - Math.abs(levelOf(b.moduleCode) - level) || a.moduleCode.localeCompare(b.moduleCode))
    .slice(0, limit)
    .map((m) => m.moduleCode);
}

/** The first `n` pool courses that pass `ok`, tried in order so the network is only asked as far as needed. */
export async function selectBackups(pool: readonly string[], ok: (code: string) => Promise<boolean>, n = 2): Promise<string[]> {
  const out: string[] = [];
  for (const c of pool) {
    if (out.length >= n) break;
    if (await ok(c).catch(() => false)) out.push(c);
  }
  return out;
}
