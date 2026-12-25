import type { Plan } from '@plannerpromax/domain';
import { Button } from '@/components/ui/button';
import { openFeedback } from '@/features/feedback/feedback-store';
import { exportPlanFile } from '@/lib/backup';

/** Shown only for a stored plan that fails validation, where edits are refused. */
export function PlanProblem({ plan, problem }: { plan: Plan; problem: string }) {
  return (
    <div role="alert" className="flex flex-col gap-1 rounded-xl border border-bad bg-surface p-4 text-[13px]">
      <p className="m-0 font-semibold">This plan has a problem.</p>
      <p className="m-0 break-words">{problem}</p>
      <p className="m-0 text-muted">Changes may not save until it is fixed.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={() => void exportPlanFile(plan)}>
          Download backup
        </Button>
        <Button size="sm" variant="outline" onClick={openFeedback}>
          Send feedback
        </Button>
      </div>
    </div>
  );
}
