import type { ManualCheck } from '@plannerpromax/curriculum';
import type { Plan, Semester } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { ListChecks, X } from 'lucide-react';
import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { useUnneededSlots } from '@/lib/unneeded';

const key = (planId: string) => `plannerpromax:finish-setup-dismissed:${planId}`;

/** What setup leaves for later: elective spaces to pick, requirements with no semester, and rules only the student can check. */
export function FinishSetup({ plan, semesters, checks }: { plan: Plan; semesters: Semester[]; checks: ManualCheck[] }) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(key(plan.id)) === '1');
  const [showChecks, setShowChecks] = useState(false);
  const unneeded = useUnneededSlots();
  const needed = plan.slots.filter((x) => !unneeded.has(x.id));
  const open = needed.filter((x) => x.sem && (x.kind === 'elective' || x.kind === 'basket'));
  const spaces = open.length;
  const now = semesters.findIndex((s) => s.id === plan.currentSem);
  const review = semesters.slice(0, Math.max(0, now)).find((s) =>
    plan.modules.some((m) => m.assumed && m.sem === s.id) || open.some((x) => x.sem === s.id));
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

  return (
    <Card aria-label="Finish setting up" className="relative flex flex-col gap-3 p-4 pr-12">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-1 top-1 grid size-11 place-items-center rounded-lg text-muted hover:bg-canvas md:size-9"
      >
        <X className="size-4" aria-hidden />
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <ListChecks className="size-4 text-accent" aria-hidden />
        <h2 className="m-0 text-base font-semibold">Next steps</h2>
        {spaces > 0 && <span className="text-xs text-muted">{spaces} elective {spaces === 1 ? 'space' : 'spaces'} to fill</span>}
      </div>
      <div className="grid gap-2 text-sm sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
        {[
          { when: 'Now', links: <>
            {review && <Link to="/plan" search={{ sem: review.id }}>Review {review.label} history</Link>}
            {!review && thisTerm && <Link to="/plan" search={{ sem: current.id }}>Choose courses for {current.label}</Link>}
          </>, visible: review || thisTerm },
          { when: 'This week', links: <>
            {review && thisTerm && <Link to="/plan" search={{ sem: current.id }}>Choose courses for {current.label}</Link>}
            {unscheduled > 0 && <Link to="/plan" search={{ tray: 1 }}>{unscheduled === 1 ? '1 requirement needs' : `${unscheduled} requirements need`} a semester</Link>}
            {checks.length > 0 && <button type="button" aria-expanded={showChecks} onClick={() => setShowChecks(!showChecks)}>{showChecks ? 'Hide rules' : 'Rules to check'}</button>}
          </>, visible: (review && thisTerm) || unscheduled || checks.length },
          { when: 'Later', links: future && <Link to="/plan" search={{ sem: future.id }}>Plan {future.label}</Link>, visible: future },
        ].filter((group) => group.visible).map(({ when, links }) => (
          <div key={when} className="flex flex-col rounded-xl bg-canvas/65 px-3 pt-2">
            <span className="text-xs font-semibold text-muted">{when}</span>
            <div className="flex flex-col font-medium text-accent [&>*]:flex [&>*]:min-h-11 [&>*]:items-center [&>*]:text-left [&>*]:hover:underline">{links}</div>
          </div>
        ))}
      </div>
      {showChecks && (
        <ul className="m-0 flex flex-col gap-2 pl-5 text-[13px]">
          {checks.map((c) => (
            <li key={c.name}>
              <b>{c.name}.</b> {c.detail}{' '}
              {c.source && (
                <a href={c.source} target="_blank" rel="noreferrer">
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
