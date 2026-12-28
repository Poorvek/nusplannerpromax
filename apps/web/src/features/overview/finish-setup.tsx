import type { ManualCheck } from '@plannerpromax/curriculum';
import type { Plan, Semester } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { CalendarDays, CalendarPlus, ChevronDown, ClipboardCheck, History, ListChecks, ListPlus, X, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { useUnneededSlots } from '@/lib/unneeded';
import { cn } from '@/lib/utils';

const key = (planId: string) => `plannerpromax:finish-setup-dismissed:${planId}`;
const foldKey = (planId: string) => `plannerpromax:finish-setup-folded:${planId}`;

/** What setup leaves for later: elective spaces to pick, requirements with no semester, and rules only the student can check. */
export function FinishSetup({ plan, semesters, checks }: { plan: Plan; semesters: Semester[]; checks: ManualCheck[] }) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(key(plan.id)) === '1');
  const [folded, setFolded] = useState(() => localStorage.getItem(foldKey(plan.id)) !== '0');
  const [showChecks, setShowChecks] = useState(false);
  const unneeded = useUnneededSlots();
  const needed = plan.slots.filter((x) => !unneeded.has(x.id));
  const open = needed.filter((x) => x.sem && (x.kind === 'elective' || x.kind === 'basket'));
  const spaces = open.length;
  const now = semesters.findIndex((s) => s.id === plan.currentSem);
  const review = semesters.slice(0, Math.max(0, now)).find((s) => plan.modules.some((m) => m.assumed && m.sem === s.id) || open.some((x) => x.sem === s.id));
  const current = semesters[now];
  const thisTerm = current && open.some((x) => x.sem === current.id);
  const futureTerms = semesters.slice(now + 1).filter((s) => open.some((x) => x.sem === s.id));
  const future = futureTerms.find((s) => s.type !== 3) ?? futureTerms[0];
  const unscheduled = needed.filter((x) => !x.sem).length;
  if (dismissed || (!review && spaces === 0 && unscheduled === 0 && checks.length === 0)) return null;

  const dismiss = () => {
    localStorage.setItem(key(plan.id), '1');
    setDismissed(true);
  };

  const fold = () => {
    localStorage.setItem(foldKey(plan.id), folded ? '0' : '1');
    setFolded(!folded);
  };

  const choose = current &&
    thisTerm && {
      Icon: ListPlus,
      step: (
        <Link to="/plan" search={{ sem: current.id }}>
          Choose courses for {current.label}
        </Link>
      ),
    };
  const groups: { when: string; steps: { Icon: LucideIcon; step: ReactNode }[] }[] = [
    {
      when: 'Now',
      steps: [
        review
          ? {
              Icon: History,
              step: (
                <Link to="/plan" search={{ sem: review.id }}>
                  Review {review.label} history
                </Link>
              ),
            }
          : choose,
      ].filter((x) => !!x),
    },
    {
      when: 'This week',
      steps: [
        review && choose,
        unscheduled > 0 && {
          Icon: CalendarPlus,
          step: (
            <Link to="/plan" search={{ tray: 1 }}>
              {unscheduled === 1 ? '1 requirement needs' : `${unscheduled} requirements need`} a semester
            </Link>
          ),
        },
        checks.length > 0 && {
          Icon: ClipboardCheck,
          step: (
            <button
              type="button"
              aria-expanded={showChecks}
              onClick={() => {
                setShowChecks(!showChecks);
                if (folded) fold();
              }}
            >
              {showChecks ? 'Hide rules' : 'Rules to check'}
            </button>
          ),
        },
      ].filter((x) => !!x),
    },
    {
      when: 'Later',
      steps: future
        ? [
            {
              Icon: CalendarDays,
              step: (
                <Link to="/plan" search={{ sem: future.id }}>
                  Plan {future.label}
                </Link>
              ),
            },
          ]
        : [],
    },
  ];
  const steps = groups.flatMap((g) => g.steps);
  const count = steps.length;

  return (
    <Card aria-label="Finish setting up" className={cn('relative flex flex-col px-4', folded ? 'py-0' : 'pb-4 pt-0')}>
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="absolute right-1 top-0 grid size-11 place-items-center rounded-lg text-muted hover:bg-canvas">
        <X className="size-4" aria-hidden />
      </button>
      <div className="mr-9 flex min-w-0 items-center gap-4">
        <h2 className="m-0 min-w-0 shrink-0 text-sm font-semibold max-sm:flex-1">
          <button type="button" aria-expanded={!folded} onClick={fold} className="flex min-h-11 w-full items-center gap-2 text-left">
            <ListChecks className="size-4 shrink-0 text-accent" aria-hidden />
            <span className="shrink-0">Next steps</span>
            <span className="min-w-0 truncate text-xs font-normal text-muted">
              {folded || spaces === 0 ? `${count} ${count === 1 ? 'step' : 'steps'}` : `${spaces} ${spaces === 1 ? 'space' : 'spaces'} to fill`}
            </span>
            <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform max-sm:ml-auto', !folded && 'rotate-180')} aria-hidden />
          </button>
        </h2>
        {/* Folded, the first step is still one click away. */}
        {folded && (
          <span className="hidden min-w-0 truncate border-l border-line pl-4 text-[13px] font-medium text-accent sm:block [&>*]:py-2 [&>*]:hover:underline">{steps[0]?.step}</span>
        )}
      </div>
      {!folded && (
        <div className="mt-1 grid gap-2 text-sm sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
          {groups
            .filter((g) => g.steps.length)
            .map(({ when, steps }) => (
              <div key={when} className="flex flex-col rounded-xl bg-canvas/65 px-3 pt-2">
                <span className="text-xs font-semibold text-muted">{when}</span>
                <ul className="m-0 flex list-none flex-col divide-y divide-line p-0 font-medium text-accent">
                  {steps.map(({ Icon, step }, i) => (
                    <li
                      key={i}
                      className="flex items-center gap-2 [&>:last-child]:flex [&>:last-child]:min-h-11 [&>:last-child]:flex-1 [&>:last-child]:items-center [&>:last-child]:text-left [&>:last-child]:hover:underline"
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      {step}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      )}
      {!folded && showChecks && (
        <ul className="m-0 mt-3 flex list-disc flex-col gap-2.5 pl-5 text-[13px] marker:text-accent">
          {checks.map((c) => (
            <li key={c.name}>
              <b className="block">{c.name}</b>
              {c.detail}{' '}
              {c.source && (
                <a href={c.source} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
                  Source
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
