import type { Plan, Semester } from '@plannerpromax/domain';
import { useCourseFacts } from '@/lib/course-facts';
import { openVenue } from '@/features/venues/venue-store';
import { CoursePicker } from './course-picker';

/** The Ctrl/Cmd+K and search-button picker for courses and rooms, available from every page. */
export function GlobalPicker({ plan, semesters, open, onOpenChange }: { plan: Plan; semesters: Semester[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  const facts = useCourseFacts(plan, semesters);
  return <CoursePicker plan={plan} semesters={semesters} facts={facts} open={open} onOpenChange={onOpenChange} onVenue={(code, sem) => openVenue({ code, sem })} />;
}
