import { evaluatePrereq, prereqNeed, prereqNode, type PrereqNode, type PrereqTree } from './prereq';
import { newModule, type Plan, type PlanModule } from './schema';
import { resultSemester } from './lifecycle';
import { isRejected } from './units';
import { BEFORE_NUS, parseSemesterId, semesterIndex, type Semester } from './semesters';

/** What we know about a course from NUSMods or the bundled catalogue. Missing fields mean "unknown", never "fine". */
export interface CourseFacts {
  prereqTree?: PrereqTree | null;
  /** Courses that must be taken in the same semester, or before (see coreqTree). */
  coreqTree?: PrereqTree | null;
  /** Some programmes may take it without the prerequisite courses (see programmeEntry). */
  programmeEntry?: boolean;
  /** NUSMods semester numbers: 1, 2, 3 (special term I), 4 (special term II). */
  offered?: readonly number[];
  /** Codes this course precludes (cannot be taken together with). */
  preclusions?: readonly string[];
  /** Exam start time (ISO) by NUSMods semester number. */
  exams?: Readonly<Record<number, string>>;
  /** Exam length in minutes by NUSMods semester number, when NUSMods gives it. */
  examMinutes?: Readonly<Record<number, number>>;
  /** Whether the course can be S/U'd, when NUSMods says. */
  su?: boolean;
  /** Graded Completed Satisfactory / Unsatisfactory only, when NUSMods says. */
  csu?: boolean;
  /** The academic year ("AY2026/27") NUSMods stopped listing this course in, when its list for that year is out. */
  unlistedIn?: string;
  /** Estimated hours a week (NUSMods workload summed), when NUSMods gives numbers. */
  weeklyHours?: number;
}

export type IssueKind = 'prereq' | 'prereq-unknown' | 'coreq' | 'not-listed' | 'not-offered' | 'precluded' | 'exam-clash';

export interface Issue {
  code: string;
  sem: string;
  kind: IssueKind;
  severity: 'error' | 'warning';
  message: string;
  /** One short line for lists, with the courses themselves in `tree`. Missing when the message is already short. */
  brief?: string;
  tree?: PrereqNode;
}

const CODE = /\b[A-Z]{2,4}\d{4}[A-Z]{0,3}\b/g;

/** Module codes mentioned in free-text NUSMods preclusion wording. */
export function codesInText(text: string | null | undefined, except?: string): string[] {
  return [...new Set((text ?? '').match(CODE) ?? [])].filter((c) => c !== except);
}

function offeredIn(offered: readonly number[], type: number): boolean {
  return type === 3 ? offered.includes(3) || offered.includes(4) : offered.includes(type);
}

/** Bridging courses that students with the usual entry qualifications or English placement skip. */
const BRIDGING = ['MA1301', 'MA1301X', 'PC1201', 'CM1417', 'CM1417X', 'LSM1301', 'ES1000', 'ES1103'].map((code) =>
  newModule({ id: code, code, sem: BEFORE_NUS, grade: 'CS', final: true }),
);

/**
 * Compulsory courses whose NUSMods prerequisite is not in the programme's own official course list, so its students cannot add it:
 * ESE 2023-24 lists no fluid mechanics, DSAAI takes ST2133 in place of ST2132, and EG1112 is no longer offered.
 */
const NOT_IN_PROGRAMME: readonly { degree: RegExp; course: string; missing: string }[] = [
  { degree: /environmental-sustainability-engineering$/, course: 'ESE3401', missing: 'CE2134' },
  { degree: /fos-dsaai$/, course: 'DSA3101', missing: 'ST2132' },
  { degree: /scale-btech-electronics-engineering$/, course: 'TEE2027', missing: 'EG1112' },
];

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
  opts: { exchange?: boolean; winter?: boolean } = {},
): Issue[] {
  const f = facts(code);
  const issues: Issue[] = [];
  const add = (kind: IssueKind, severity: Issue['severity'], message: string, more?: Pick<Issue, 'brief' | 'tree'>) => issues.push({ code, sem, kind, severity, message, ...more });
  const others = plan.modules.filter((m) => m.code !== code && !isRejected(m));
  const type = parseSemesterId(sem)?.type ?? 1;
  // The December break comes after Semester 1, so that semester's courses are done by then.
  const by = opts.winter && type === 1 ? sem.replace(/S1$/, 'S2') : sem;

  if (f?.prereqTree) {
    const tree = f.prereqTree;
    const evaluate = (extra: PlanModule[]) => evaluatePrereq(tree, { ...plan, modules: [...others, ...extra] }, semesters, by);
    const r = evaluate([]);
    /** The same rule as a tree, and a line saying what to do about it. */
    const drawn = (extra: PlanModule[], line: (need: string) => string) => {
      const node = prereqNode(tree, { ...plan, modules: [...others, ...extra] }, semesters, by);
      return node ? { brief: line(prereqNeed(node)), tree: node } : undefined;
    };
    if (r.status === 'unknown')
      add(
        'prereq-unknown',
        'warning',
        `Check the prerequisite grade: ${r.missing.join('; ')}.`,
        drawn([], () => 'Check your prerequisite grade.'),
      );
    if (r.status === 'unmet') {
      // Level-1000 courses usually list bridging modules as the alternative to A-level or equivalent entry
      // qualifications, which a plan cannot see, and some higher ones (MA2001, ES2002) list nothing else.
      // Students with those (the default) need no warning; others get one to check.
      const bridged = evaluate(BRIDGING);
      const entry = plan.entryQualified === false ? [] : BRIDGING;
      const missing = (plan.entryQualified === false ? r : bridged).missing.join('; ');
      // An earlier space whose options include the prerequisite will meet it once the student picks.
      const picked = () => plan.slots.filter((x) => x.sem).flatMap((x) => x.codes.map((c) => newModule({ id: c, code: c, sem: x.sem! })));
      // "4 of any MS course" can also come from spaces that take any course.
      const openBefore = () => plan.slots.some((x) => x.sem && !x.codes.length && semesterIndex(semesters, x.sem) < semesterIndex(semesters, sem));
      // A course in the plan may rule out the one asked for (RE1708 replaces RE1707), so the student cannot add it.
      const replaced = () => others.flatMap((m) => (facts(m.code)?.preclusions ?? []).map((c) => newModule({ id: c, code: c, sem: m.sem })));
      if (/^[A-Z]+1\d{3}/.test(code) || bridged.status === 'met') {
        if (plan.entryQualified === false)
          add(
            'prereq-unknown',
            'warning',
            `Needs ${missing}, or an equivalent (e.g. A-level).`,
            drawn([], (n) => `Needs ${n}, or an equivalent (e.g. A-level).`),
          );
      } else if (bridged.status === 'unknown')
        add(
          'prereq-unknown',
          'warning',
          `Check the prerequisite grade: ${missing}.`,
          drawn(entry, () => 'Check your prerequisite grade.'),
        );
      else if (evaluate([...BRIDGING, ...picked()]).status !== 'unmet' || (/\d+ of: any /.test(missing) && openBefore()))
        add(
          'prereq-unknown',
          'warning',
          `Depends on a course you haven't picked yet: ${missing}.`,
          drawn(entry, () => 'Depends on a course you haven’t picked yet.'),
        );
      else if (evaluate([...BRIDGING, ...picked(), ...replaced()]).status !== 'unmet')
        add(
          'prereq-unknown',
          'warning',
          `Asks for ${missing}, which a course in your plan replaces. Check with your faculty.`,
          drawn(entry, () => 'Your plan replaces a prerequisite. Check with your faculty.'),
        );
      else if (NOT_IN_PROGRAMME.some((x) => x.course === code && x.missing === missing && x.degree.test(plan.degreeId ?? '') && !others.some((m) => m.code === x.missing)))
        add(
          'prereq-unknown',
          'warning',
          `NUSMods asks for ${missing}, which your degree doesn't list. Check with your faculty.`,
          drawn(entry, (n) => `Your degree doesn’t list ${n}. Check with your faculty.`),
        );
      else if (f.programmeEntry)
        add(
          'prereq-unknown',
          'warning',
          `Needs ${missing}, unless your programme lets you in. Check NUSMods.`,
          drawn(entry, (n) => `Take ${n} first, unless your programme lets you in.`),
        );
      else
        add(
          'prereq',
          'error',
          `Prerequisites not met by ${semLabel(semesters, sem)}: ${missing}.`,
          drawn(entry, (n) => `Take ${n} first.`),
        );
    }
  }
  // The host university has its own rules on what goes together.
  if (f?.coreqTree && !opts.exchange) {
    // A space in the plan that could be the other course will settle it.
    const spaces = plan.slots.filter((x) => x.sem).flatMap((x) => x.codes.map((c) => newModule({ id: c, code: c, sem: x.sem! })));
    const together = (extra: PlanModule[]) => evaluatePrereq(f.coreqTree!, { ...plan, modules: [...others, ...extra] }, semesters, sem, true);
    if (together(spaces).status === 'unmet') {
      const node = prereqNode(f.coreqTree, { ...plan, modules: others }, semesters, sem, true);
      add(
        'coreq',
        'warning',
        `Take it in the same semester as ${together([]).missing.join(' and ')}.`,
        node ? { brief: `Take ${prereqNeed(node)} in the same semester.`, tree: node } : undefined,
      );
    }
  }
  // A course in a finished semester did run, whatever NUSMods lists.
  const offering = !opts.exchange && semesterIndex(semesters, sem) >= semesterIndex(semesters, plan.currentSem);
  if (offering && f?.unlistedIn) add('not-listed', 'warning', `Not offered in ${f.unlistedIn}, according to NUSMods.`);
  if (offering && f?.offered && f.offered.length > 0 && !offeredIn(f.offered, type)) {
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
    const start = Date.parse(exam);
    const end = (from: number, x?: CourseFacts) => from + (x?.examMinutes?.[type] ?? 120) * 60_000;
    for (const m of others.filter((x) => x.sem === sem)) {
      const other = facts(m.code);
      const theirs = Date.parse(other?.exams?.[type] ?? '');
      // Overlapping times clash; one starting as the other ends does not.
      if (theirs < end(start, f) && start < end(theirs, other))
        add(
          'exam-clash',
          'error',
          `Exam clashes with ${m.code} (${new Date(exam).toLocaleString('en-SG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Singapore' })}).`,
        );
    }
  }
  return issues;
}

/** Issues for every module still to come. Completed history, graded or not, is not second-guessed. */
export function checkPlan(plan: Plan, semesters: readonly Semester[], facts: (code: string) => CourseFacts | undefined): Map<string, Issue[]> {
  const out = new Map<string, Issue[]>();
  const now = semesterIndex(semesters, plan.currentSem);
  for (const m of plan.modules) {
    if (m.final || isRejected(m) || semesterIndex(semesters, resultSemester(m, semesters)) < now) continue;
    const issues = checkCourse(plan, semesters, m.code, m.sem, facts, { exchange: m.exchange, winter: m.winter });
    if (issues.length) out.set(m.id, issues);
  }
  return out;
}
