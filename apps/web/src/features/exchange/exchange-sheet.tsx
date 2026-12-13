import { semesterExchangeSummary } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { ArrowRight, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { CoursePicker } from '@/features/plan/course-picker';
import { useCourseFacts } from '@/lib/course-facts';
import { usePlan } from '@/lib/plan-context';
import { MappedCourseRow } from './mapped-course-row';
import { useExchangeMapping } from './use-exchange-mapping';

/** One exchange semester's mapping work, over the plan, so the student keeps their place. */
export function ExchangeSheet({ sem, onClose }: { sem: string | null; onClose: () => void }) {
  const { plan, semesters } = usePlan();
  const facts = useCourseFacts(plan, semesters);
  const mapping = useExchangeMapping(plan, semesters);
  const rows = sem ? plan.modules.filter((m) => m.sem === sem && m.exchange) : [];
  const spaces = sem ? plan.slots.filter((s) => s.sem === sem) : [];
  const host = sem ? plan.exchangeHosts[sem] : '';
  const summary = sem ? semesterExchangeSummary(plan, sem, mapping.rateFor(sem).credit) : null;
  // Fields save on blur, so blur first: closing with Esc or the X still keeps what was typed.
  const close = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    onClose();
  };

  return (
    <>
      <Sheet open={sem !== null} onOpenChange={(o) => !o && close()}>
        {sem && (
          <SheetContent aria-describedby="exchange-sheet-desc">
            <DialogTitle className="pr-10">{mapping.label(sem)} · Exchange</DialogTitle>
            <DialogDescription id="exchange-sheet-desc" className="flex flex-wrap items-center gap-2">
              <span>{host || 'No host university yet'}</span>
              {summary && summary.totalUnits > 0 && (
                <Badge tone={summary.approvedUnits === summary.totalUnits ? 'good' : 'neutral'}>
                  {summary.approvedUnits}/{summary.totalUnits}u approved
                </Badge>
              )}
            </DialogDescription>

            {rows.length === 0 && spaces.length === 0 && <p className="m-0 mt-4 text-[13px] text-muted">No courses mapped yet.</p>}

            <ul className="m-0 mt-4 flex list-none flex-col gap-2 p-0">
              {rows.map((m) => (
                <MappedCourseRow key={m.id} {...mapping.rowProps(m)} />
              ))}
              {spaces.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => mapping.openPick(s)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl border-[1.5px] border-dashed border-line-strong px-3 py-2 text-left text-[13px] text-muted hover:border-accent hover:text-accent"
                  >
                    <Plus className="size-4" aria-hidden />
                    <span className="flex-1">Map: {s.label}</span>
                    <span>{s.units}u</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex flex-wrap gap-1">
              <Button variant="ghost" onClick={() => mapping.openPick(mapping.anotherCourse(sem))}>
                <Plus aria-hidden /> Map another course
              </Button>
              <Button variant="ghost" onClick={() => mapping.addUnlisted(sem)}>
                <Plus aria-hidden /> No exact NUS course
              </Button>
            </div>

            <Link
              to="/exchange"
              search={{ sem }}
              onClick={close}
              className="mt-4 inline-flex min-h-10 items-center gap-1.5 self-start text-[13px] font-medium text-accent underline-offset-2 hover:underline"
            >
              Open Exchange page <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </SheetContent>
        )}
      </Sheet>
      <CoursePicker
        plan={plan}
        semesters={semesters}
        facts={facts}
        open={mapping.pick !== null}
        onOpenChange={(o) => !o && mapping.closePicker()}
        slot={mapping.pick}
        initialSem={mapping.pick?.sem ?? undefined}
      />
    </>
  );
}
