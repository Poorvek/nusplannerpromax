import { SuggestInput } from '@/components/ui/pickers';
import { SEP_UNIVERSITIES, sepUniversitiesFor } from '@/features/exchange/sep';

const suggest = (list: typeof SEP_UNIVERSITIES) => list.map((u) => ({ value: u.name, hint: u.country }));
const ALL = suggest(SEP_UNIVERSITIES);

/**
 * Host university field with suggestions from the NUS SEP partner list as you type.
 * With a faculty, only U-wide partners and that faculty's own show. Any name can still be entered.
 */
export function UniversityInput({ value, onCommit, label, className, faculty }: { value: string; onCommit: (v: string) => void; label: string; className?: string; faculty?: string }) {
  const suggestions = faculty ? suggest(sepUniversitiesFor(faculty)) : ALL;
  return <SuggestInput suggestions={suggestions} value={value} onCommit={onCommit} label={label} placeholder="Start typing, e.g. KU Leuven" className={className} />;
}
