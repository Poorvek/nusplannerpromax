import { needsCsuGrading, toCsuGrading, type Plan, type Semester } from '@plannerpromax/domain';
import { useEffect } from 'react';
import { useCourseFacts } from '@/lib/course-facts';
import { plans } from '@/lib/plans';

/** Saves NUSMods' CS/CU grading onto courses added before it was known, so grades, GPA and S/U all treat them right. */
export function GradingSync({ plan, semesters }: { plan: Plan; semesters: Semester[] }) {
  const facts = useCourseFacts(plan, semesters);
  useEffect(() => {
    const ids = new Set(plan.modules.filter((m) => needsCsuGrading(m, facts(m.code)?.csu)).map((m) => m.id));
    if (!ids.size) return;
    // Quiet if the plan can't be saved: the app shell already says why.
    plans
      .update(plan.id, 'Matched CS/CU grading to NUSMods', (d) => {
        for (const m of d.modules) if (ids.has(m.id)) toCsuGrading(m);
      })
      .catch(() => undefined);
  }, [plan, facts]);
  return null;
}
