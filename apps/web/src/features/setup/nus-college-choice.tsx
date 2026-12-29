import { ChipToggles, ChoiceField } from '@/components/ui/pickers';

/** The "NUS College student" toggle beside a degree. Greyed out for intakes NUS College has not published. */
export function NusCollegeChoice({ offer, on, onChange }: { offer: 'available' | 'unpublished' | null; on: boolean; onChange: (on: boolean) => void }) {
  if (!offer) return null;
  return (
    <ChoiceField label="NUS College" hint={offer === 'unpublished' ? 'Not published for your intake yet.' : undefined}>
      <ChipToggles
        label="NUS College"
        options={[{ value: 'nusc', label: 'NUS College student', disabled: offer === 'unpublished' }]}
        value={on && offer === 'available' ? ['nusc'] : []}
        onChange={(v) => onChange(v.length > 0)}
      />
    </ChoiceField>
  );
}
