import type { Plan } from '@plannerpromax/domain';
import { additionalName } from './resolve';
import type { CurriculumData } from './types';

/** Remove a minor without regenerating courses or changing the student's semester choices. */
export function removeMinor(data: CurriculumData, plan: Plan, id: string): void {
  if (!plan.combination?.minors.includes(id)) throw new Error('That minor is no longer in this plan.');
  const programme = `Minor: ${additionalName(data, 'minor', id)}`;
  plan.combination.minors = plan.combination.minors.filter((m) => m !== id);
  for (const m of plan.modules) m.programmes = m.programmes.filter((p) => p !== programme);
  // release reserved minor spaces as electives in the same semesters, keeping total planned units
  for (const s of plan.slots) {
    if (s.programme !== programme) continue;
    Object.assign(s, { programme: 'Primary degree', category: 'UE', label: 'Unrestricted electives', codes: [], detail: '', kind: 'elective' });
    delete s.suggest;
  }
}
