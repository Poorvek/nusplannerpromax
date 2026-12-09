import { FAILING_RESULTS, gradePoint } from './grades';
import { resultSemester } from './lifecycle';
import type { Plan, PlanModule } from './schema';
import { semesterIndex, type Semester } from './semesters';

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
 */
export function evaluatePrereq(tree: PrereqTree, plan: Plan, semesters: readonly Semester[], targetSem: string): PrereqResult {
  const before = semesterIndex(semesters, targetSem);
  const earlier = plan.modules.filter(
    (m) => semesterIndex(semesters, resultSemester(m, semesters)) < before && !(m.final && FAILING_RESULTS.has(m.grade)),
  );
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
  const met = parts.filter((p) => p.status === 'met').length;
  if (met >= n) return { status: 'met', missing: [] };
  const unknown = parts.filter((p) => p.status === 'unknown').length;
  const label = n === 1 ? 'one of' : `${n} of`;
  const options_ = parts.map((p, i) => p.missing.join(' and ') || describe(options[i]!)).join(', ');
  return { status: met + unknown >= n ? 'unknown' : 'unmet', missing: [`${label}: ${options_}`] };
}

function evaluateLeaf(leaf: string, earlier: readonly PlanModule[]): PrereqResult {
  const [pattern = '', minGrade] = leaf.split(':');
  const candidates = earlier.filter((m) => leafMatches(pattern, m.code));
  if (!candidates.length) return { status: 'unmet', missing: [describe(leaf)] };
  const minPoint = minGrade ? gradePoint(minGrade) : undefined;
  // No grade, or a bare pass (D), is met by any planned or passed attempt: planned modules are assumed passes.
  if (minPoint === undefined || minPoint <= (gradePoint('D') ?? 1)) return { status: 'met', missing: [] };
  const passedWithGrade = candidates.some((m) => {
    if (!m.final) return false;
    if (m.grade === 'S' || m.grade === 'CS') return minPoint <= 1; // S means at least D
    const gp = gradePoint(m.grade);
    return gp !== undefined && gp >= minPoint;
  });
  if (passedWithGrade) return { status: 'met', missing: [] };
  if (candidates.some((m) => !m.final)) return { status: 'unknown', missing: [`${describe(leaf)} (grade not final yet)`] };
  return { status: 'unmet', missing: [describe(leaf)] };
}

function describe(tree: PrereqTree): string {
  if (typeof tree !== 'string') return 'a combined condition';
  const [pattern = '', grade] = tree.split(':');
  const code = pattern.endsWith('%') ? `any ${pattern.slice(0, -1)} course` : pattern;
  return grade && grade !== 'D' ? `${code} (at least ${grade})` : code;
}

/** Whether a module runs in a semester type, given the semesters NUSMods lists for it. */
export function isOffered(offered: readonly number[], semesterType: number): boolean {
  return offered.length === 0 || offered.includes(semesterType);
}
