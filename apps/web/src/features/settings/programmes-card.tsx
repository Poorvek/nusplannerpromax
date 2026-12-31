import { ADDITIONAL_LABEL, addProgramme, additionalName, additionalOptions, type AdditionalKind, type CurriculumData } from '@plannerpromax/curriculum';
import type { Plan } from '@plannerpromax/domain';
import { useState } from 'react';
import { Card, CardTitle } from '@/components/ui/card';
import { savePlan, toast } from '@/components/toaster';
import { RemoveProgrammeDialog } from '@/features/requirements/remove-programme-dialog';
import { ProgrammeSearch } from '@/features/setup/option-search';
import { useLandOn } from '@/lib/hooks';
import { newId } from '@/lib/utils';

/** Add or remove minors, second majors and specialisations once the plan is made. */
export function ProgrammesCard({ data, plan }: { data: CurriculumData; plan: Plan }) {
  const [removing, setRemoving] = useState<{ kind: AdditionalKind; id: string } | null>(null);
  useLandOn(window.location.hash === '#programmes' ? 'programmes' : '');
  const c = plan.combination;
  const rows = [
    { kind: 'specialisation', label: 'Specialisations', selected: c?.specialisations ?? [], max: 3 },
    { kind: 'minor', label: 'Minors', selected: c?.minors ?? [], max: 3 },
    { kind: 'major', label: 'Second majors', selected: c?.secondMajors ?? [], max: 2 },
  ] as const;

  async function toggle(kind: AdditionalKind, id: string, on: boolean) {
    if (on) return setRemoving({ kind, id });
    const what = `${ADDITIONAL_LABEL[kind].toLowerCase()} in ${additionalName(data, kind, id)}`;
    if (await savePlan(plan.id, `Added ${what}`, (d) => addProgramme(data, d, kind, id, newId))) toast(`Added ${what}. Its spaces are in your plan.`);
  }

  return (
    <Card id="programmes" tabIndex={-1} aria-labelledby="programmes-title" className="flex scroll-mt-20 flex-col gap-5">
      <div>
        <CardTitle id="programmes-title">Minors, majors and specialisations</CardTitle>
        <p className="m-0 mt-1 whitespace-pre-line text-xs text-muted">{'New ones use your free elective spaces.\nYour courses and grades stay as they are.'}</p>
      </div>
      {rows.map(({ kind, label, selected, max }) => {
        const options = additionalOptions(data, kind, plan.matricYear, plan.degreeId);
        // One this intake no longer offers can still be removed.
        const rest = selected.filter((id) => !options.some((o) => o.id === id)).map((id) => ({ id, name: additionalName(data, kind, id) }));
        if (options.length + rest.length === 0) return null;
        return (
          <ProgrammeSearch
            key={kind}
            label={label}
            options={[...options, ...rest] as typeof options}
            selected={[...selected]}
            onToggle={(id) => void toggle(kind, id, (selected as readonly string[]).includes(id))}
            max={max}
          />
        );
      })}
      {removing && <RemoveProgrammeDialog data={data} plan={plan} {...removing} onClose={() => setRemoving(null)} />}
    </Card>
  );
}
