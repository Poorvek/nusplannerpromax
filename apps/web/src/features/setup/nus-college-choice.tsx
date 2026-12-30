import { ChipGroup, ChoiceField } from '@/components/ui/pickers';

const QUESTION = 'Are you a NUSC student?';

/** The NUS College question beside a degree. "Yes" is greyed out for intakes NUS College has not published. */
export function NusCollegeChoice({ offer, on, onChange }: { offer: 'available' | 'unpublished' | null; on: boolean; onChange: (on: boolean) => void }) {
  if (!offer) return null;
  const answer = on && offer === 'available' ? 'yes' : 'no';
  return (
    <ChoiceField label={QUESTION} hint={offer === 'unpublished' ? 'Not published for your intake yet.' : undefined}>
      <ChipGroup
        label={QUESTION}
        size="sm"
        options={[
          { value: 'yes', label: 'Yes', disabled: offer === 'unpublished' },
          { value: 'no', label: 'No' },
        ]}
        value={answer}
        onChange={(v) => v !== answer && onChange(v === 'yes')}
      />
    </ChoiceField>
  );
}
