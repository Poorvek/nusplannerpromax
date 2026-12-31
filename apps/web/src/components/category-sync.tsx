import { categoryInElectiveSpace, refileCurriculum } from '@plannerpromax/curriculum';
import { semesterIndex, type Plan, type Semester } from '@plannerpromax/domain';
import { useEffect } from 'react';
import { useCurriculum } from '@/lib/curriculum';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { newId } from '@/lib/utils';

const KEY = 'category-repair-v1:';
const COLLEGE_KEY = 'college-repair-v1:';

/**
 * Setup once saved taken courses as unrestricted electives unless they were compulsory, so GE pillars, ID/CD and
 * major electives showed as open. Re-allocates those courses once per plan; a category changed by hand later stays.
 */
export function CategorySync({ plan, semesters }: { plan: Plan; semesters: Semester[] }) {
  const curriculum = useCurriculum();
  useEffect(() => {
    if (curriculum.status !== 'ready' || localStorage.getItem(KEY + plan.id)) return;
    const data = curriculum.data;
    localStorage.setItem(KEY + plan.id, '1');
    const order = plan.modules.filter((m) => m.category === 'UE' && !m.exchange).sort((a, b) => semesterIndex(semesters, a.sem) - semesterIndex(semesters, b.sem));
    if (!order.some((m) => categoryInElectiveSpace(data, plan, m.code) !== 'UE')) return;
    void plans
      .update(plan.id, 'Counted taken courses towards their requirements', (d) => {
        for (const o of order) {
          const m = d.modules.find((x) => x.id === o.id);
          // One at a time, so a pillar already cleared by an earlier course leaves the next as an elective.
          if (m) m.category = categoryInElectiveSpace(data, d, m.code);
        }
      })
      .catch(() => localStorage.removeItem(KEY + plan.id));
  }, [plan, semesters, curriculum]);

  /**
   * Before 2.2.7, switching NUS College or a residential college's programme off left GE courses as electives.
   * Files them again, once, in plans whose undo history shows they were in one.
   */
  useEffect(() => {
    if (curriculum.status !== 'ready' || localStorage.getItem(COLLEGE_KEY + plan.id)) return;
    const data = curriculum.data;
    localStorage.setItem(COLLEGE_KEY + plan.id, '1');
    if (plan.combination?.nusCollege || plan.combination?.utcp) return;
    void (async () => {
      const history = await db.snapshots.where('planId').equals(plan.id).sortBy('createdAt');
      const inCollege = history.findLast((s) => s.plan.combination?.nusCollege || s.plan.combination?.utcp)?.plan.combination;
      if (!inCollege) return;
      const refiled = (p: Plan) => refileCurriculum(data, { ...p, combination: inCollege }, structuredClone(p), newId);
      if (refiled(plan).modules.every((m, i) => m.category === plan.modules[i]!.category)) return;
      await plans.update(plan.id, 'Counted GE courses towards their requirements again', (d) => void Object.assign(d, refiled(d)));
    })().catch(() => localStorage.removeItem(COLLEGE_KEY + plan.id));
  }, [plan, curriculum]);
  return null;
}
