import type { Issue } from './checks';
import type { Plan } from './schema';
import { semesterIndex, type Semester } from './semesters';
import { suUsage } from './su';
import { semesterLoad, unitBreakdown } from './units';

export const HEALTH_LOAD_MIN = 18;

const FINAL_YEAR_PROJECT = /dissertation|final year project|honours (project|thesis)|\bthesis\b/i;

/**
 * NUS's 18-unit minimum does not apply to the final semester before graduating, or to a semester on
 * industrial attachment or doing a final year project. Exchange semesters follow the host's load.
 */
export function underloadAllowed(plan: Plan, semesters: readonly Semester[], semId: string): boolean {
  if (plan.exchangeSems.includes(semId) || plan.internships.some((i) => i.sem === semId)) return true;
  const here = plan.modules.filter((m) => m.sem === semId || (m.split && semId in m.split));
  if (here.some((m) => FINAL_YEAR_PROJECT.test(m.title))) return true;
  const used = (id: string) =>
    plan.modules.some((m) => m.sem === id || (m.split && id in m.split)) || plan.slots.some((x) => x.sem === id) || plan.internships.some((i) => i.sem === id);
  const last = [...semesters].reverse().find((s) => s.type !== 3 && used(s.id));
  return last?.id === semId;
}

export interface HealthFix {
  label: string;
  why: string;
  /** Where to fix it: a path, optionally with a deep link such as /plan?open=<moduleId>, /plan?sem=<id> or /plan?tray=1. */
  href?: string;
}

/** Deep link to the course an issue is about (its sheet opens on the plan page). Falls back to the plan page. */
export function issueHref(plan: Plan, issue: Issue): string {
  const m = plan.modules.find((x) => x.code === issue.code && x.sem === issue.sem) ?? plan.modules.find((x) => x.code === issue.code);
  return m ? `/plan?open=${encodeURIComponent(m.id)}` : '/plan';
}

export interface PlanHealth {
  score: number;
  fixes: HealthFix[];
}

/**
 * Plan health: starts at 100 and loses points for each kind of problem, each with a cap so one
 * issue type cannot zero the score.
 *   - prereq / preclusion / not offered errors: 8 each, up to 40
 *   - warnings (checks to confirm): 2 each, up to 10
 *   - units the plan doesn't cover at all: 1 per 4u, up to 25
 *   - semesters ahead under 18 units: 4 each, up to 16
 *   - S/U selections over the allowance: 10
 *   - compulsory courses missing from the plan (opts.missingCore): 3 each, up to 15
 * Fixes are the three biggest deductions.
 */
export function planHealth(
  plan: Plan,
  semesters: readonly Semester[],
  issues: readonly Issue[] = [],
  opts: { missingCore?: number; target?: number | null; skipSlots?: ReadonlySet<string>; minLoad?: number } = {},
): PlanHealth {
  const parts: (HealthFix & { penalty: number })[] = [];
  const add = (penalty: number, fix: HealthFix) => penalty > 0 && parts.push({ penalty, ...fix });

  const errorList = issues.filter((i) => i.severity === 'error');
  const warningList = issues.filter((i) => i.severity !== 'error');
  const errors = errorList.length;
  const warnings = warningList.length;
  const first = errorList[0];
  add(Math.min(40, errors * 8), {
    label: errors === 1 ? `Fix ${first!.code}` : `Fix ${errors} problems, starting with ${first?.code}`,
    why: errors === 1 ? (first!.brief ?? first!.message) : 'Prerequisites, preclusions or semester offering do not work out.',
    href: first ? issueHref(plan, first) : '/plan',
  });
  const firstWarning = warningList[0];
  add(Math.min(10, warnings * 2), {
    label: warnings === 1 ? `Check ${firstWarning!.code}` : `Check ${warnings} things, starting with ${firstWarning?.code}`,
    why: warnings === 1 ? (firstWarning!.brief ?? firstWarning!.message) : 'Some details could not be confirmed.',
    href: firstWarning ? issueHref(plan, firstWarning) : '/plan',
  });

  // Part-time degrees plan lighter semesters; they pass 0 to skip the load check.
  const minLoad = opts.minLoad ?? HEALTH_LOAD_MIN;
  const target = opts.target === undefined ? (plan.combination?.totalUnits ?? null) : opts.target;
  const { notPlaced } = unitBreakdown(plan, semesters, target, opts.skipSlots);
  // Only units the plan doesn't cover at all count; when a requirement is taken is up to the student.
  add(Math.min(25, Math.floor(notPlaced / 4)), { label: `Cover ${notPlaced}u`, why: 'Your plan is short of the units your degree needs.', href: '/requirements' });

  const current = semesterIndex(semesters, plan.currentSem);
  const off = semesters.filter((s) => {
    // Only semesters ahead: the current one is already registered.
    if (s.index <= current || s.type === 3 || underloadAllowed(plan, semesters, s.id)) return false;
    // Spaces the plan's courses already cover don't count, as on the board.
    const u = semesterLoad(plan, s.id) + plan.slots.filter((x) => x.sem === s.id && !opts.skipSlots?.has(x.id)).reduce((n, x) => n + x.units, 0);
    // Taking more than the usual load is allowed, so only light semesters cost points.
    return u > 0 && u < minLoad;
  });
  add(Math.min(16, off.length * 4), {
    label: `Balance ${off.map((s) => s.label).join(', ')}`,
    why: `Aim for at least ${minLoad} units a semester.`,
    href: off[0] ? `/plan?sem=${off[0].id}` : '/plan',
  });

  if (suUsage(plan, semesters).overdrawn) add(10, { label: 'Reduce S/U selections', why: 'You have selected more S/U units than you can use.', href: '/settings' });

  const core = opts.missingCore ?? 0;
  add(Math.min(15, core * 3), {
    label: `Add ${core} compulsory course${core === 1 ? '' : 's'}`,
    why: 'Your degree needs them and they are not in the plan.',
    href: '/requirements',
  });

  const total = parts.reduce((n, p) => n + p.penalty, 0);
  return {
    score: Math.max(0, Math.round(100 - total)),
    fixes: parts
      .sort((a, b) => b.penalty - a.penalty)
      .slice(0, 3)
      .map(({ penalty: _p, ...f }) => f),
  };
}
