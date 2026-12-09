import { SuggestInput } from '@/components/ui/pickers';
import { UNIVERSITIES } from '@/data/universities';

const SUGGESTIONS = UNIVERSITIES.map(([value, hint]) => ({ value, hint }));

/** Host university field with suggestions as you type. Any name can still be entered. */
export function UniversityInput({ value, onCommit, label, className }: { value: string; onCommit: (v: string) => void; label: string; className?: string }) {
  return <SuggestInput suggestions={SUGGESTIONS} value={value} onCommit={onCommit} label={label} placeholder="Start typing, e.g. KU Leuven" className={className} />;
}
