import { gradePoint } from './grades';
import { resultSemester } from './lifecycle';
import type { Plan, PlanModule } from './schema';
import { BEFORE_NUS, semesterIndex, type Semester } from './semesters';
import { earnsNothing } from './units';

/**
 * Prerequisite tree in the NUSMods v2 format:
 * a leaf "CS2040:C" (module, optional minimum grade; "%" is a prefix wildcard such as "NTW%:D"),
 * or { and: [...] }, { or: [...] }, or { nOf: [n, [...]] }.
 */
export type PrereqTree =
  | string
  | { and: PrereqTree[] }
  | { or: PrereqTree[] }
  | { nOf: [number, PrereqTree[]] }
  /** NUSMods cohort conditions, e.g. { cohort: { rule: 'MUST_BE_IN', years: ['S:2017'] } }, optionally with `then`. */
  | { cohort: { rule: string; years: string[] }; then?: PrereqTree }
  | { programType: unknown };

/** Whether a matriculation year falls in NUSMods cohort bounds such as "S:2017" (from) or "E:2018" (until). */
export function inCohort(years: readonly string[], matricYear: number): boolean {
  return years.every((y) => {
    const m = /^([SE]):(\d{4})/.exec(y);
    if (!m) return true;
    return m[1] === 'S' ? matricYear >= Number(m[2]) : matricYear <= Number(m[2]);
  });
}

/**
 * Whether NUSMods' prerequisite text lets some programmes in without any of the courses it names, as for Computer Engineering in EE4204:
 * "must have completed 1 of ... OR must be undertaking ...". The prerequisite tree leaves that part out.
 */
export function programmeEntry(text: string | null | undefined): boolean {
  let rule = (text ?? '').split(/\bTHEN\b/i).at(-1)!;
  // Drop brackets inside names, such as "(Hons)", so the rest are grouping.
  for (let prev = ''; prev !== rule;) {
    prev = rule;
    rule = rule.replace(/\((?![^()]*\bmust\b)[^()]*\)/gi, ' ');
  }
  const tokens = rule
    .split(/(\(|\)|\bAND\b|\bOR\b)/i)
    .map((t) => t.trim())
    .filter(Boolean);
  let i = 0;
  const atom = (): boolean => {
    if (tokens[i] !== '(') return /must be (undertaking|year)/i.test(tokens[i++] ?? '');
    i++;
    const inside = any();
    i++;
    return inside;
  };
  const all = (): boolean => {
    let ok = atom();
    while (/^and$/i.test(tokens[i] ?? '')) {
      i++;
      ok = atom() && ok;
    }
    return ok;
  };
  const any = (): boolean => {
    let ok = all();
    while (/^or$/i.test(tokens[i] ?? '')) {
      i++;
      ok = all() || ok;
    }
    return ok;
  };
  return /must have completed/i.test(rule) && any();
}

/**
 * Courses NUSMods says must be taken together with this one ("must be enrolled in 1 of ME3162E, ME2162E/TME2162"), as a tree.
 * Rules that also depend on a cohort or programme are left out rather than guessed.
 */
export function coreqTree(text: string | null | undefined): PrereqTree | null {
  const rule = (text ?? '').split(/\bTHEN\b/i);
  if (rule.length !== 2 || !/undergraduate/i.test(rule[0]!) || /cohort|must be undertaking|must be year|must have/i.test(rule[1]!)) return null;
  const clauses = rule[1]!.split(/must be enrolled in/i).slice(1);
  if (!clauses.length) return null;
  const parts = clauses.map((c): PrereqTree | null => {
    const codes = [...c.matchAll(/(beginning with\s+)?\b([A-Z]{2,4}\d{1,4}[A-Z]{0,3})\b/g)].map((m) => `${m[2]}${m[1] ? '%' : ''}`);
    if (!codes.length) return null;
    if (codes.length === 1) return codes[0]!;
    if (/^\s*\(?\s*all of/i.test(c)) return { and: codes };
    const n = Number(/^\s*\(?\s*(\d+) of/i.exec(c)?.[1] ?? 1);
    return n > 1 ? { nOf: [n, codes] } : { or: codes };
  });
  if (parts.some((p) => p === null)) return null;
  if (parts.length === 1) return parts[0]!;
  const joins = clauses.slice(0, -1).map((c) => /\b(AND|OR)\b[\s(]*$/i.exec(c)?.[1]?.toUpperCase());
  if (joins.every((j) => j === 'AND')) return { and: parts as PrereqTree[] };
  if (joins.every((j) => j === 'OR')) return { or: parts as PrereqTree[] };
  return null;
}

export type PrereqStatus = 'met' | 'unmet' | 'unknown';

export interface PrereqResult {
  status: PrereqStatus;
  /** Human-readable conditions still missing, for display. */
  missing: string[];
}

function leafMatches(pattern: string, code: string): boolean {
  if (pattern.endsWith('%')) return code.startsWith(pattern.slice(0, -1));
  return code === pattern;
}

/**
 * Evaluate a prerequisite tree for a module planned in `targetSem`.
 * Only modules whose result lands before that semester count. A planned or unfinished module
 * is an assumed pass for "met" checks, but a minimum grade on it stays "unknown" until the grade is final.
 * `sameSem` also counts that semester's own courses, for courses that must be taken together.
 */
export function evaluatePrereq(tree: PrereqTree, plan: Plan, semesters: readonly Semester[], targetSem: string, sameSem = false): PrereqResult {
  const before = semesterIndex(semesters, targetSem) + (sameSem ? 1 : 0);
  const earlier = plan.modules.filter((m) => semesterIndex(semesters, resultSemester(m, semesters)) < before && !earnsNothing(m));
  return evaluate(tree, earlier, plan.matricYear);
}

function evaluate(tree: PrereqTree, earlier: readonly PlanModule[], cohort: number): PrereqResult {
  if (typeof tree === 'string') return evaluateLeaf(tree, earlier);
  if ('cohort' in tree) {
    const inside = inCohort(tree.cohort.years, cohort) !== tree.cohort.rule.startsWith('MUST_NOT');
    if (tree.cohort.rule === 'IF_IN') return inside && tree.then ? evaluate(tree.then, earlier, cohort) : { status: 'met', missing: [] };
    return inside ? { status: 'met', missing: [] } : { status: 'unmet', missing: ['your matriculation cohort'] };
  }
  // Programme-type conditions depend on records the plan does not hold; NUSMods registration enforces them.
  if ('programType' in tree) return { status: 'met', missing: [] };
  if ('and' in tree) {
    const parts = tree.and.map((t) => evaluate(t, earlier, cohort));
    return {
      status: parts.some((p) => p.status === 'unmet') ? 'unmet' : parts.some((p) => p.status === 'unknown') ? 'unknown' : 'met',
      missing: parts.flatMap((p) => p.missing),
    };
  }
  if ('or' in tree) return evaluateNOf(1, tree.or, earlier, cohort);
  if ('nOf' in tree) return evaluateNOf(tree.nOf[0], tree.nOf[1], earlier, cohort);
  return { status: 'unknown', missing: ['Unrecognised prerequisite rule'] };
}

function evaluateNOf(n: number, options: readonly PrereqTree[], earlier: readonly PlanModule[], cohort: number): PrereqResult {
  const parts = options.map((t) => evaluate(t, earlier, cohort));
  // "3 of any PS course" is one option that three courses meet, so a pattern counts each course it matches, once.
  const matched = new Map<string, PrereqStatus>();
  const rules: PrereqStatus[] = [];
  options.forEach((t, i) => {
    if (typeof t !== 'string') return rules.push(parts[i]!.status);
    const [pattern = '', grade] = t.split(':');
    for (const { code } of earlier.filter((m) => leafMatches(pattern, m.code))) {
      const { status } = evaluateLeaf(grade ? `${code}:${grade}` : code, earlier);
      if (matched.get(code) !== 'met') matched.set(code, status);
    }
  });
  const count = (s: PrereqStatus) => [...rules, ...matched.values()].filter((x) => x === s).length;
  const met = count('met');
  if (met >= n) return { status: 'met', missing: [] };
  const unknown = count('unknown');
  const label = n === 1 ? 'one of' : `${n} of`;
  const options_ = parts.map((p, i) => p.missing.join(' and ') || describe(options[i]!)).join(', ');
  return { status: met + unknown >= n ? 'unknown' : 'unmet', missing: [`${label}: ${options_}`] };
}

function evaluateLeaf(leaf: string, earlier: readonly PlanModule[]): PrereqResult {
  const [pattern = '', minGrade] = leaf.split(':');
  const candidates = earlier.filter((m) => leafMatches(pattern, m.code));
  if (!candidates.length) return { status: 'unmet', missing: [describe(leaf)] };
  // NUS normally doesn't accept an incomplete course as a prerequisite.
  if (candidates.every((m) => m.grade === 'IC')) return { status: 'unknown', missing: [`${describe(leaf)} (incomplete)`] };
  const minPoint = minGrade ? gradePoint(minGrade) : undefined;
  // No grade, or a bare pass (D), is met by any planned or passed attempt: planned modules are assumed passes.
  if (minPoint === undefined || minPoint <= (gradePoint('D') ?? 1)) return { status: 'met', missing: [] };
  const passedWithGrade = candidates.some((m) => {
    if (!m.final) return false;
    if (m.su) return false; // The letter grade no longer shows.
    const gp = gradePoint(m.grade);
    return gp !== undefined && gp >= minPoint;
  });
  if (passedWithGrade) return { status: 'met', missing: [] };
  // Passed on exchange, S/U'd or exempted: there is no letter grade to compare, so the faculty decides.
  if (candidates.some((m) => m.final && (m.su || gradePoint(m.grade) === undefined))) return { status: 'unknown', missing: [`${describe(leaf)} (yours has no letter grade)`] };
  if (candidates.some((m) => !m.final)) return { status: 'unknown', missing: [`${describe(leaf)} (grade not final yet)`] };
  return { status: 'unmet', missing: [describe(leaf)] };
}

function describe(tree: PrereqTree): string {
  if (typeof tree !== 'string') return 'a combined condition';
  const [pattern = '', grade] = tree.split(':');
  const stem = pattern.replace('%', '');
  // "RE1707%" is RE1707 and its variants; "PS%" is any PS course.
  const code = pattern.endsWith('%') && !/\d{4}$/.test(stem) ? `any ${stem} course` : stem;
  return grade && grade !== 'D' ? `${code} (at least ${grade})` : code;
}

/** A prerequisite rule checked against the plan, ready to draw: a course, or a group of which `need` must be met. */
export interface PrereqNode {
  status: PrereqStatus;
  /** A course, or empty for a group. */
  label: string;
  /** The semester a course that would count is planned in, when that is too late. */
  lateIn?: string;
  need?: number;
  options?: PrereqNode[];
}

/**
 * The rule as a tree with what the plan already meets marked. Conditions with nothing to show (cohort, programme) are left out,
 * groups of one collapse, and a group already met keeps only the courses that met it.
 */
export function prereqNode(tree: PrereqTree, plan: Plan, semesters: readonly Semester[], targetSem: string, sameSem = false): PrereqNode | null {
  const at = (m: PlanModule) => semesterIndex(semesters, resultSemester(m, semesters));
  const before = semesterIndex(semesters, targetSem) + (sameSem ? 1 : 0);
  const taken = plan.modules.filter((m) => !earnsNothing(m));
  const earlier = taken.filter((m) => at(m) < before);
  const visit = (t: PrereqTree): PrereqNode | null => {
    if (typeof t === 'string') {
      const r = evaluateLeaf(t, earlier);
      const late = r.status === 'unmet' ? taken.find((m) => at(m) >= before && leafMatches(t.split(':')[0]!, m.code)) : undefined;
      // Exempted, or covered by an A-level or the like.
      const exempt = r.status === 'met' && earlier.filter((m) => leafMatches(t.split(':')[0]!, m.code)).every((m) => m.sem === BEFORE_NUS);
      return { status: r.status, label: (r.missing[0] ?? describe(t)) + (exempt ? ' (before NUS)' : ''), ...(late && { lateIn: semesters.find((x) => x.id === late.sem)?.label }) };
    }
    if ('cohort' in t) return t.cohort.rule === 'IF_IN' && t.then && inCohort(t.cohort.years, plan.matricYear) ? visit(t.then) : null;
    if ('programType' in t) return null;
    const children = 'and' in t ? t.and : 'or' in t ? t.or : 'nOf' in t ? t.nOf[1] : [];
    const { status } = evaluate(t, earlier, plan.matricYear);
    let options = children.map(visit).filter((x) => x !== null);
    if (!options.length) return null;
    if (options.length === 1 && !('nOf' in t && t.nOf[0] > 1)) return options[0]!;
    const need = 'and' in t ? options.length : 'nOf' in t ? t.nOf[0] : 1;
    if (status === 'met' && !('and' in t)) options = options.filter((x) => x.status === 'met');
    if (status === 'met' && options.length === 1) return options[0]!;
    return { status, label: '', need, options };
  };
  return visit(tree);
}

/** What is still missing, short enough for one line: "CS2040", "CS1010 or CS1101S", "1 of 9 courses", "courses from 3 groups". */
export function prereqNeed(node: PrereqNode): string {
  if (!node.options) return node.label;
  const all = node.need === node.options.length;
  const open = node.options.filter((x) => x.status !== 'met');
  if (all) return open.length <= 2 ? open.map(prereqNeed).join(' and ') : `courses from ${open.length} groups`;
  if (node.need === 1 && open.length === 2 && open.every((x) => !x.options)) return open.map(prereqNeed).join(' or ');
  if (node.options.some((x) => x.options)) return `${node.need} of ${node.options.length} options`;
  // "4 of any MS course" is one option that four courses meet.
  if (node.options.length === 1) return `${node.need} courses`;
  return `${node.need} of ${node.options.length} courses`;
}

/** Whether a module runs in a semester type, given the semesters NUSMods lists for it. */
export function isOffered(offered: readonly number[], semesterType: number): boolean {
  return offered.length === 0 || offered.includes(semesterType);
}
