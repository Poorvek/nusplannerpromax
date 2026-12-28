import { useGlide } from '@/components/ui/glide';
import type { Plan } from '@plannerpromax/domain';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { CalendarDays, Sparkles } from 'lucide-react';
import { savePlan } from '@/components/toaster';
import { usePlan } from '@/lib/plan-context';
import { cn } from '@/lib/utils';
import { KeyDates } from './key-dates-view';
import { WhatIf } from './what-if';

const TABS = [
  { id: 'dates', label: 'Key dates', Icon: CalendarDays },
  { id: 'whatif', label: 'What if', Icon: Sparkles },
] as const;

/** Explore: two tabs. Key dates from the NUS calendar, and a sandbox for trying changes to the plan. */
export function ExploreView() {
  const { plan, semesters } = usePlan();
  const search = useSearch({ strict: false }) as { tab?: string };
  const navigate = useNavigate();
  const tab = search.tab === 'whatif' ? 'whatif' : 'dates';
  const marker = useGlide(tab);
  const update = (reason: string, fn: (d: Plan) => void) => void savePlan(plan.id, reason, fn);
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <div>
          <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Explore</p>
          <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Dates and what ifs</h1>
        </div>
        <div role="tablist" aria-label="Explore" className="flex w-full rounded-[9px] border border-line-strong bg-surface p-0.5 sm:w-fit">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              tabIndex={tab === id ? 0 : -1}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const first = event.key === 'Home' || (event.key !== 'End' && id === 'whatif');
                const next = document.getElementById(first ? 'tab-dates' : 'tab-whatif');
                next?.focus();
                next?.click();
              }}
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              onClick={() => void navigate({ to: '/explore', search: id === 'whatif' ? { tab: 'whatif' } : {}, replace: true })}
              className={cn(
                'relative flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium sm:flex-none md:min-h-8',
                tab === id ? 'bg-accent-soft text-ink' : 'text-muted hover:text-ink',
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}{tab === id && marker}
            </button>
          ))}
        </div>
      </header>
      {tab === 'dates' ? (
        <section role="tabpanel" id="panel-dates" aria-labelledby="tab-dates" className="flex flex-col gap-3">
          <KeyDates plan={plan} semesters={semesters} update={update} />
        </section>
      ) : (
        <section role="tabpanel" id="panel-whatif" aria-labelledby="tab-whatif" className="flex flex-col gap-3">
          <p className="m-0 text-[13px] text-muted">Try a change without touching your plan.</p>
          <WhatIf plan={plan} />
        </section>
      )}
    </div>
  );
}
