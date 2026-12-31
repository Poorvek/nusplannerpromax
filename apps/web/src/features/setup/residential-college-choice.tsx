import { RC_NAMES, utcpAvailable, type ResidentialCollege, type ResolvedDegree } from '@plannerpromax/curriculum';
import type { PlanCombination } from '@plannerpromax/domain';
import { ChoiceField, ChipGroup } from '@/components/ui/pickers';

export function ResidentialCollegeChoice({
  degree,
  combination,
  onChange,
  onEngagement,
  onApc,
}: {
  degree: ResolvedDegree;
  combination: PlanCombination | null;
  onChange: (college: ResidentialCollege | undefined, full: boolean) => void;
  onEngagement?: (on: boolean) => void;
  onApc?: (on: boolean) => void;
}) {
  const college = combination?.residentialCollege;
  const available = college && !combination?.secondDegree && utcpAvailable(degree, college);
  return (
    <div className="flex flex-col gap-3">
      <ChoiceField label="Are you staying in a residential college?" hint="Choose your college. Full UTCP enrolment is separate from staying there.">
        <ChipGroup
          label="Residential college"
          size="sm"
          value={college ?? ''}
          options={[
            { value: '', label: 'No RC' },
            ...Object.entries(RC_NAMES).map(([value, label]) => ({ value, label, disabled: value === 'acacia' && degree.requestedCohort < 2025 })),
          ]}
          onChange={(v) => onChange((v || undefined) as ResidentialCollege | undefined, !!v && !combination?.secondDegree && utcpAvailable(degree, v as ResidentialCollege))}
        />
      </ChoiceField>
      {college && (
        <ChoiceField
          label="College programme"
          hint={
            available
              ? 'Choose Full UTCP only if you are enrolled in the complete two-year programme. Residence-only, senior and reduced programmes do not receive the full-block exemptions.'
              : 'Your programme has a tailored or reduced college pathway. Full-block exemptions are not applied; follow your faculty-approved arrangement.'
          }
        >
          <ChipGroup
            label="College programme"
            size="sm"
            value={combination?.utcp && available ? 'full' : 'residence'}
            options={[
              { value: 'full', label: 'Full UTCP', disabled: !available },
              { value: 'residence', label: 'Residence only / reduced programme' },
            ]}
            onChange={(v) => onChange(college, v === 'full')}
          />
        </ChoiceField>
      )}
      {college === 'acacia' && combination?.utcp && onApc && (
        <ChoiceField
          label="Acacia programming exemption (APC)"
          hint="Select Yes only for an approved CS1010 programming exemption. Your fifth UTCP course will then be home-faculty Data Literacy."
        >
          <ChipGroup
            label="Acacia programming exemption (APC)"
            size="sm"
            value={combination.utcpAcaciaApc ? 'yes' : 'no'}
            options={[
              { value: 'no', label: 'No APC exemption' },
              { value: 'yes', label: 'Approved APC exemption' },
            ]}
            onChange={(v) => onApc(v === 'yes')}
          />
        </ChoiceField>
      )}
      {college && combination?.utcp && available && college !== 'rc4' && onEngagement && (
        <ChoiceField
          label="College community engagement"
          hint={
            college === 'capt' ? 'Confirm only after CAPT’s co-curricular CE programme is complete.' : 'Confirm after completing your college’s C&E Senior Seminar requirement.'
          }
        >
          <ChipGroup
            label="College community engagement"
            size="sm"
            value={combination.utcpEngagement ? 'done' : 'pending'}
            options={[
              { value: 'pending', label: 'Still to complete' },
              { value: 'done', label: 'Completed' },
            ]}
            onChange={(v) => onEngagement(v === 'done')}
          />
        </ChoiceField>
      )}
    </div>
  );
}
