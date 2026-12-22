import { evaluatePrereq, type PrereqTree } from './prereq';
import type { Plan } from './schema';
import { resultSemester } from './lifecycle';
import { parseSemesterId, semesterIndex, type Semester } from './semesters';

/** What we know about a course from NUSMods or the bundled catalogue. Missing fields mean "unknown", never "fine". */
export interface CourseFacts {
  prereqTree?: PrereqTree | null;
  /** NUSMods semester numbers: 1, 2, 3 (special term I), 4 (special term II). */
  offered?: readonly number[];
  /** Codes this course precludes (cannot be taken together with). */
  preclusions?: readonly string[];
  /** Exam start time (ISO) by NUSMods semester number. */
  exams?: Readonly<Record<number, string>>;
  /** Whether the course can be S/U'd, when NUSMods says. */
  su?: boolean;
  /** Graded Completed Satisfactory / Unsatisfactory only, when NUSMods says. */
  csu?: boolean;
  /** The academic year ("AY2026/27") NUSMods stopped listing this course in, when its list for that year is out. */
  unlistedIn?: string;
  /** Estimated hours a week (NUSMods workload summed), when NUSMods gives numbers. */
  weeklyHours?: number;
}

export type IssueKind = 'prereq' | 'prereq-unknown' | 'not-listed' | 'not-offered' | 'precluded' | 'exam-clash';

export interface Issue {
  code: string;
  sem: string;
  kind: IssueKind;
  severity: 'error' | 'warning';
  message: string;
}

const CODE = /\b[A-Z]{2,4}\d{4}[A-Z]{0,3}\b/g;

/** Module codes mentioned in free-text NUSMods preclusion wording. */
export function codesInText(text: string | null | undefined, except?: string): string[] {
  return [...new Set((text ?? '').match(CODE) ?? [])].filter((c) => c !== except);
}

function offeredIn(offered: readonly number[], type: number): boolean {
  return type === 3 ? offered.includes(3) || offered.includes(4) : offered.includes(type);
}

const semLabel = (semesters: readonly Semester[], id: string) => semesters.find((s) => s.id === id)?.label ?? id;

/**
 * Checks one course in one semester against the rest of the plan: prerequisites, offering,
 * preclusions and exam clashes. Used both for modules already in the plan and for a candidate
 * before the student adds it.
 */
export function checkCourse(
  plan: Plan,
  semesters: readonly Semester[],
  code: string,
  sem: string,
  facts: (code: string) => CourseFacts | undefined,
  opts: { exchange?: boolean } = {},
): Issue[] {
  const f = facts(code);
  const issues: Issue[] = [];
  const add = (kind: IssueKind, severity: Issue['severity'], message: string) => issues.push({ code, sem, kind, severity, message });
  const others = plan.modules.filter((m) => m.code !== code);
  const type = parseSemesterId(sem)?.type ?? 1;

  if (f?.prereqTree) {
    const without = { ...plan, modules: others };
    const r = evaluatePrereq(f.prereqTree, without, semesters, sem);
    // Level-1000 courses usually list bridging modules as the alternative to A-level or equivalent entry
    // qualifications, which a plan cannot see. Students with those (the default) need no warning; others get one to check.
    const entryLevel = /^[A-Z]+1\d{3}/.test(code);
    if (r.status === 'unmet' && entryLevel) {
      if (plan.entryQualified === false) add('prereq-unknown', 'warning', `Needs ${r.missing.join('; ')}, or an equivalent (e.g. A-level).`);
    } else if (r.status === 'unmet') add('prereq', 'error', `Prerequisites not met by ${semLabel(semesters, sem)}: ${r.missing.join('; ')}.`);
    else if (r.status === 'unknown') add('prereq-unknown', 'warning', `Check the prerequisite grade: ${r.missing.join('; ')}.`);
  }
  if (!opts.exchange && f?.unlistedIn) add('not-listed', 'warning', `Not offered in ${f.unlistedIn}, according to NUSMods.`);
  if (!opts.exchange && f?.offered && f.offered.length > 0 && !offeredIn(f.offered, type)) {
    const names = f.offered.map((n) => (n === 1 ? 'Semester 1' : n === 2 ? 'Semester 2' : n === 3 ? 'Special term I' : 'Special term II'));
    add('not-offered', 'error', `Only offered in ${names.join(' and ')}.`);
  }
  const precluded = new Set(f?.preclusions ?? []);
  for (const m of others) {
    if (precluded.has(m.code) || facts(m.code)?.preclusions?.includes(code)) {
      add('precluded', 'error', `Precluded by ${m.code}.`);
    }
  }
  // Exchange courses sit the partner university's exams, not NUS's.
  const exam = opts.exchange ? undefined : f?.exams?.[type];
  if (exam) {
    for (const m of others.filter((x) => x.sem === sem)) {
      if (facts(m.code)?.exams?.[type] === exam)
        add('exam-clash', 'error', `Exam clashes with ${m.code} (${new Date(exam).toLocaleString('en-SG', { dateStyle: 'medium', timeStyle: 'short' })}).`);
    }
  }
  return issues;
}

/** Issues for every module still to come. Completed history, graded or not, is not second-guessed. */
export function checkPlan(plan: Plan, semesters: readonly Semester[], facts: (code: string) => CourseFacts | undefined): Map<string, Issue[]> {
  const out = new Map<string, Issue[]>();
  const now = semesterIndex(semesters, plan.currentSem);
  for (const m of plan.modules) {
    if (m.final || semesterIndex(semesters, resultSemester(m, semesters)) < now) continue;
    const issues = checkCourse(plan, semesters, m.code, m.sem, facts, { exchange: m.exchange });
    if (issues.length) out.set(m.id, issues);
  }
  return out;
}
