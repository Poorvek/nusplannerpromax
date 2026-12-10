import { draftToPlanContent, type CurriculumData, type DraftPlan } from '@plannerpromax/curriculum';
import { emptyPlan, type Slot } from '@plannerpromax/domain';
import { useMemo } from 'react';
import { CoursePicker } from '@/features/plan/course-picker';
import { catalogueFacts } from '@/lib/curriculum';
import { newId } from '@/lib/utils';
import type { WizardState } from './answers';

export type SetupPick = { code: string; title: string; units: number; sem: string; category: string; programmes: string[] };

/**
 * The course picker during setup, before the plan exists.
 * It checks picks against a preview of the plan built from the answers so far.
 */
export function SetupPicker({
  data,
  a,
  draft,
  semesters,
  open,
  sem,
  slot,
  onClose,
  onAdd,
}: {
  data: CurriculumData;
  a: WizardState;
  draft: DraftPlan;
  semesters: DraftPlan['semesters'];
  open: boolean;
  sem?: string;
  slot: Slot | null;
  onClose: () => void;
  onAdd: (pick: SetupPick) => void;
}) {
  const preview = useMemo(
    () => ({
      ...emptyPlan({ id: 'setup-preview', name: '', matricYear: a.matricYear }),
      currentSem: a.currentSem,
      degreeId: a.degreeId,
      ...draftToPlanContent(data, a, draft, newId),
    }),
    [data, a, draft],
  );
  const facts = useMemo(() => (code: string) => catalogueFacts(data, code), [data]);
  return <CoursePicker plan={preview} semesters={semesters} facts={facts} open={open} onOpenChange={(o) => !o && onClose()} initialSem={sem} slot={slot} onAdd={onAdd} />;
}

/** A draft elective space as a plan slot the picker can fill. */
export const slotFromDraft = (x: DraftPlan['slots'][number], key: string): Slot => ({
  id: `setup-${key}`,
  sem: x.sem!,
  units: x.units,
  category: x.category,
  label: x.label,
  detail: x.detail,
  programme: x.programme,
  codes: x.codes,
  kind: x.kind,
  ...(x.suggest ? { suggest: x.suggest } : {}),
});
