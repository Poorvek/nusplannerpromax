import { categoryInElectiveSpace } from '@plannerpromax/curriculum';
import { semesterIndex, type Plan, type Semester } from '@plannerpromax/domain';
import { useEffect } from 'react';
import { useCurriculum } from '@/lib/curriculum';
import { plans } from '@/lib/plans';

const KEY = 'category-repair-v1:';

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
  return null;
}
