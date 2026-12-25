import type { Plan } from '@plannerpromax/domain';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Briefcase, Globe2 } from 'lucide-react';
import { savePlan } from '@/components/toaster';
import { usePlan } from '@/lib/plan-context';
import { cn } from '@/lib/utils';
import { ExchangeWorkspace } from './exchange-workspace';
import { InternshipsCard } from './internships-card';

const TABS = [
  { id: 'exchange', label: 'Exchange', Icon: Globe2 },
  { id: 'internships', label: 'Internships', Icon: Briefcase },
] as const;

/** Away from NUS: two tabs, the exchange workspace and internships. */
export function ExchangeView() {
  const { plan, semesters } = usePlan();
  const search = useSearch({ strict: false }) as { tab?: string; sem?: string };
  const navigate = useNavigate();
  const tab = search.tab === 'internships' ? 'internships' : 'exchange';
  const update = (reason: string, fn: (d: Plan) => void) => void savePlan(plan.id, reason, fn);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <div>
          <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Away</p>
          <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Exchange and internships</h1>
        </div>
        <div role="tablist" aria-label="Exchange and internships" className="flex w-full rounded-[9px] border border-line-strong bg-surface p-0.5 sm:w-fit">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              onClick={() => tab !== id && void navigate({ to: '/exchange', search: id === 'internships' ? { tab: 'internships' } : { sem: search.sem } })}
              className={cn(
                'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium transition-colors sm:flex-none md:min-h-8',
                tab === id ? 'bg-ink text-inverse' : 'text-muted hover:text-ink',
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
      </header>
      {tab === 'exchange' ? (
        <section role="tabpanel" id="panel-exchange" aria-labelledby="tab-exchange" className="flex flex-col gap-5">
          <ExchangeWorkspace />
        </section>
      ) : (
        <section role="tabpanel" id="panel-internships" aria-labelledby="tab-internships" className="flex flex-col gap-5">
          <InternshipsCard plan={plan} semesters={semesters} update={update} />
        </section>
      )}
    </div>
  );
}
