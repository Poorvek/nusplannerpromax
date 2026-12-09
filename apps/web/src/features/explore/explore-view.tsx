import type { Plan } from '@plannerpromax/domain';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { KeyDates } from './key-dates-view';
import { WhatIf } from './what-if';

/** Explore: the dates coming up, filled in from the NUS calendar, and a sandbox for trying changes to the plan. */
export function ExploreView() {
  const { plan, semesters } = usePlan();
  const update = (reason: string, fn: (d: Plan) => void) => void plans.update(plan.id, reason, fn);
  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Explore</p>
        <h1 className="m-0 text-2xl font-semibold tracking-tight md:text-[28px]">Dates and what ifs</h1>
      </header>
      <section aria-labelledby="dates-title" className="flex flex-col gap-3">
        <h2 id="dates-title" className="m-0 text-lg font-semibold">
          Key dates
        </h2>
        <KeyDates plan={plan} semesters={semesters} update={update} />
      </section>
      <section aria-labelledby="whatif-title" className="flex flex-col gap-3">
        <h2 id="whatif-title" className="m-0 text-lg font-semibold">
          What if…
        </h2>
        <p className="m-0 text-[13px] text-muted">Try a change without touching your plan.</p>
        <WhatIf plan={plan} />
      </section>
    </div>
  );
}
