import { checkCourse, evaluatePrereq, parseSemesterId, semesterIndex, type CourseFacts, type Plan, type PlanModule, type Semester, type Slot } from '@plannerpromax/domain';

/** Projects, internships and clinical work are done at NUS or with an employer, so a host course can't stand in for them. */
const AT_NUS = /dissertation|final year project|\bthesis\b|honours|capstone|internship|attachment|practicum|clinical|industr(y|ial) (experience|project|training)/i;

export interface MapIdea {
  key: string;
  /** Set for a course already planned; otherwise the idea is a requirement still to fill. */
  course?: PlanModule;
  slot?: Slot;
  /** Why it suits this exchange, or what to watch for. */
  why: string;
  tone: 'accent' | 'neutral' | 'warn';
}

/**
 * What else in the plan could be cleared on this exchange, best first: courses planned for the same semester at NUS,
 * requirements many courses can fill, then planned courses. Courses that later ones depend on come last, since a rejected mapping
 * would hold those up. Only courses whose prerequisites are met by then are listed.
 */
export function mapIdeas(
  plan: Plan,
  semesters: readonly Semester[],
  sem: string,
  facts: (code: string) => CourseFacts | undefined,
  { label, unneeded }: { label: (sem: string) => string; unneeded: ReadonlySet<string> },
): MapIdea[] {
  const at = (s: string) => semesterIndex(semesters, s);
  const here = at(sem);
  const now = at(plan.currentSem);
  if (here < now) return [];
  // In winter the semester's own courses are taken at NUS.
  const winter = !plan.exchangeSems.includes(sem);
  const ideas: (MapIdea & { rank: number })[] = [];

  for (const m of plan.modules) {
    const clash = m.sem === sem && !winter;
    if (m.final || m.exchange || m.split || AT_NUS.test(m.title) || (!clash && at(m.sem) <= here)) continue;
    if (plan.internships.some((i) => i.code === m.code)) continue;
    const runs = [...new Set(facts(m.code)?.offered?.filter((n) => n <= 2))];
    const only = runs.length === 1 ? runs[0] : undefined;
    if (clash) {
      const missed = only !== undefined && only === parseSemesterId(sem)?.type;
      ideas.push({ key: m.id, course: m, why: missed ? `You’re away, and NUS only runs it in Sem ${only}` : 'You’re away when it’s planned', tone: 'warn', rank: 0 });
      continue;
    }
    if (checkCourse(plan, semesters, m.code, sem, facts, { exchange: true, winter }).some((i) => i.severity === 'error')) continue;
    const without = { ...plan, modules: plan.modules.filter((x) => x.id !== m.id) };
    const needs = plan.modules.find((x) => {
      const tree = facts(x.code)?.prereqTree;
      if (!tree || x.final || x.exchange || x.id === m.id || at(x.sem) <= at(m.sem)) return false;
      return evaluatePrereq(tree, plan, semesters, x.sem).status !== 'unmet' && evaluatePrereq(tree, without, semesters, x.sem).status === 'unmet';
    });
    if (needs) ideas.push({ key: m.id, course: m, why: `${needs.code} needs it, so get it approved early`, tone: 'neutral', rank: 4 });
    else if (only) ideas.push({ key: m.id, course: m, why: `NUS only runs it in Sem ${only}`, tone: 'accent', rank: 2 });
    else ideas.push({ key: m.id, course: m, why: `Planned for ${label(m.sem)}`, tone: 'neutral', rank: 3 });
  }

  // The same requirement can have several spaces: one idea each.
  const seen = new Set<string>();
  for (const s of plan.slots) {
    const key = `${s.programme}|${s.label}`;
    if (s.kind === 'internship' || s.kind === 'exchange' || unneeded.has(s.id) || seen.has(key) || AT_NUS.test(s.label) || (s.sem !== null && at(s.sem) <= here)) continue;
    seen.add(key);
    const from = s.sem === null ? '' : ` · from ${label(s.sem)}`;
    const any = s.category === 'UE' && !s.codes.length;
    ideas.push({
      key: s.id,
      slot: s,
      why: `${any ? 'Any course can fill it' : s.codes.length ? `${s.codes.length} NUS course${s.codes.length === 1 ? '' : 's'} can fill it` : 'More than one course can fill it'}${from}`,
      tone: 'accent',
      rank: s.codes.length === 1 ? 3 : 1,
    });
  }
  // Within a kind, more choice is easier to match; otherwise the order of the plan.
  const choice = (i: MapIdea) => (i.slot ? i.slot.codes.length || Infinity : 0);
  return ideas.sort((a, b) => a.rank - b.rank || (choice(a) === choice(b) ? 0 : choice(b) - choice(a)));
}
