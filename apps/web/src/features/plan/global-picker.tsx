import type { Plan, Semester } from '@plannerpromax/domain';
import { useCourseFacts } from '@/lib/course-facts';
import { openVenue } from '@/features/venues/venue-store';
import { CoursePicker } from './course-picker';

/** The Ctrl/Cmd+K and search-button picker for courses and rooms, available from every page. */
export function GlobalPicker({
  plan,
  semesters,
  open,
  onOpenChange,
  anchor,
}: {
  plan: Plan;
  semesters: Semester[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The search pill it unfolds from; without one it opens as a dialog. */
  anchor?: HTMLElement | null;
}) {
  const facts = useCourseFacts(plan, semesters);
  return <CoursePicker plan={plan} semesters={semesters} facts={facts} open={open} onOpenChange={onOpenChange} anchor={anchor} onVenue={(code, sem) => openVenue({ code, sem })} />;
}
