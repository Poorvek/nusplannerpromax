import { requirementProgress } from '@plannerpromax/curriculum';
import { checkPlan, isRejected, planHealth, semesterLoad, suUsage, underloadAllowed, unitBreakdown, type Plan, type Semester } from '@plannerpromax/domain';
import { loadBand } from '@plannerpromax/curriculum';
import { useCallback, useMemo, useState } from 'react';
import { lastTermMilestone } from '@/lib/academic-calendar';
import { useCourseFacts } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { nusName } from '@/features/exchange/exchange-check';
import type { FixItem } from '@/features/plan/plan-items';

/** Used only when the plan has no degree set. */
export const LOAD_MIN = 18;

/** Everything in the plan that needs sorting out, worst first, with the plan health score. */
export function useAlerts(plan: Plan, semesters: Semester[]) {
  const curriculum = useCurriculum();
  const facts = useCourseFacts(plan, semesters);
  const req = useMemo(() => (curriculum.status === 'ready' ? requirementProgress(curriculum.data, plan) : null), [curriculum, plan]);
  const issues = useMemo(() => checkPlan(plan, semesters, facts), [plan, semesters, facts]);

  return useMemo(() => {
    const known = req?.total.target ?? plan.combination?.totalUnits ?? null;
    const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
    const skip = new Set(req?.unneeded);
    const units = unitBreakdown(plan, semesters, known, skip);
    const su = suUsage(plan, semesters);
    const missingCore = req?.compulsory.filter((g) => g.status === 'missing').length ?? 0;
    // Part-time degrees plan fewer units every semester.
    const partTime = !!req && loadBand(req.degree).target < 20;
    const loadFlags = semesters.filter((s) => {
      if (partTime || s.index <= currentIndex || s.type === 3 || underloadAllowed(plan, semesters, s.id)) return false;
      const u = semesterLoad(plan, s.id) + plan.slots.filter((x) => x.sem === s.id && !skip.has(x.id)).reduce((n, x) => n + x.units, 0);
      // A heavy semester is the student's call, so only light ones are flagged; the board notes heavy ones.
      return u > 0 && u < LOAD_MIN;
    });
    const all = [...issues.values()].flat();
    const health = planHealth(plan, semesters, all, {
      missingCore,
      target: known,
      skipSlots: skip,
      minLoad: partTime ? 0 : undefined,
    });
    const courseItems: FixItem[] = [...issues.entries()]
      .flatMap(([id, list]) => list.map((issue, n) => ({ id, issue, n })))
      .map(({ id, issue, n }) => ({
        key: `${id}:${n}`,
        severity: issue.severity,
        text: `${issue.code}: ${issue.message}`,
        brief: issue.brief && `${issue.code}: ${issue.brief}`,
        // Scroll to and highlight the course, and open its sheet to fix it.
        href: `/plan?show=${encodeURIComponent(id)}&open=${encodeURIComponent(id)}`,
      }));
    const items: FixItem[] = [
      ...courseItems,
      ...plan.modules
        .filter(isRejected)
        .map((m) => ({
          key: `rejected:${m.id}`,
          severity: 'warning' as const,
          text: `${nusName(m)}: mapping rejected, pick another`,
          href: `/exchange?sem=${m.sem}`,
        })),
      ...(missingCore > 0
        ? [{ key: 'core', severity: 'warning' as const, text: `${missingCore} compulsory course${missingCore > 1 ? 's' : ''} not in your plan`, href: '/requirements#core' }]
        : []),
      ...loadFlags.map((s) => ({ key: `load:${s.id}`, severity: 'warning' as const, text: `${s.label} is under ${LOAD_MIN} units`, href: `/plan?sem=${s.id}` })),
      ...(units.notPlaced > 0
        ? [{ key: 'unplaced', severity: 'warning' as const, text: `Your plan is ${units.notPlaced}u short of your degree`, href: '/requirements#to-choose' }]
        : []),
      ...(su.overdrawn ? [{ key: 'su', severity: 'warning' as const, text: 'S/U selections exceed your allowance', href: '/#su' }] : []),
    ].sort((a, b) => Number(b.severity === 'error') - Number(a.severity === 'error'));
    return { items, health: health.score };
  }, [plan, semesters, req, issues]);
}

interface Dismissed {
  /** The term the dismissals belong to: a new term brings every alert back. */
  term: string | null;
  keys: string[];
}

const storeKey = (planId: string) => `plannerpromax:dismissed-alerts:${planId}`;
/** An alert is the same alert only while its wording is: a changed problem shows again. */
export const alertId = (i: FixItem) => `${i.key}|${i.text}`;

/** Alerts the student has hidden, per plan, until they change or a new term starts. */
export function useDismissed(planId: string) {
  // Singapore's date, so dismissed alerts come back as the new term starts there.
  const term = lastTermMilestone(new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10));
  const [state, setState] = useState<Dismissed>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey(planId)) ?? 'null') as Dismissed | null;
      return saved && saved.term === term ? saved : { term, keys: [] };
    } catch {
      return { term, keys: [] };
    }
  });
  const save = useCallback(
    (keys: string[]) => {
      const next = { term, keys };
      localStorage.setItem(storeKey(planId), JSON.stringify(next));
      setState(next);
    },
    [planId, term],
  );
  return {
    dismissed: new Set(state.keys),
    dismiss: (id: string) => save([...new Set([...state.keys, id])]),
    restore: () => save([]),
  };
}
