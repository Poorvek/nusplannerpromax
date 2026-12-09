import type { Plan, Semester } from '@plannerpromax/domain';
import type { ModuleSummary } from '@plannerpromax/nusmods';
import { levelOf, type CategoryFilter } from '../plan/course-filter';

/** The first regular semester after the current one, or null when none is left. Special terms, exchange and internship terms are skipped. */
export function nextRegularSem(plan: Plan, semesters: readonly Semester[]): Semester | null {
  const now = semesters.find((s) => s.id === plan.currentSem);
  if (!now) return null;
  return semesters.find((s) => s.index > now.index && s.type !== 3 && !plan.exchangeSems.includes(s.id) && !plan.internships.some((i) => i.sem === s.id)) ?? null;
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
