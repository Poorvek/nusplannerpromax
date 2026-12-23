import type { ManualCheck } from '@plannerpromax/curriculum';
import type { Plan, Semester } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { ListChecks, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const key = (planId: string) => `plannerpromax:finish-setup-dismissed:${planId}`;

/** What setup leaves for later: elective spaces to pick, requirements with no semester, and rules only the student can check. */
export function FinishSetup({ plan, semesters, checks }: { plan: Plan; semesters: Semester[]; checks: ManualCheck[] }) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(key(plan.id)) === '1');
  const [showChecks, setShowChecks] = useState(false);
  const now = semesters.findIndex((s) => s.id === plan.currentSem);
  const future = new Set(semesters.slice(Math.max(now, 0)).map((s) => s.id));
  const open = plan.slots.filter((x) => x.sem && future.has(x.sem) && (x.kind === 'elective' || x.kind === 'basket'));
  const spaces = open.length;
  const firstOpen = semesters.find((s) => open.some((x) => x.sem === s.id));
  const unscheduled = plan.slots.filter((x) => !x.sem).length;
  if (dismissed || (spaces === 0 && unscheduled === 0 && checks.length === 0)) return null;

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
      <div className="flex items-start gap-2.5">
        <ListChecks className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        <div className="flex flex-col gap-1 text-[13px]">
          <b className="text-sm">Finish setting up</b>
          {spaces > 0 && <span>{spaces === 1 ? '1 elective space' : `${spaces} elective spaces`} to fill.</span>}
          {unscheduled > 0 && <span>{unscheduled === 1 ? '1 requirement needs' : `${unscheduled} requirements need`} a semester.</span>}
          {checks.length > 0 && <span>{checks.length === 1 ? '1 rule' : `${checks.length} rules`} to check yourself.</span>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {(spaces > 0 || unscheduled > 0) && (
          <Button asChild variant="primary">
            <Link to="/plan" search={firstOpen ? { sem: firstOpen.id } : { tray: 1 }}>
              Open your plan
            </Link>
          </Button>
        )}
        {checks.length > 0 && (
          <Button variant="outline" aria-expanded={showChecks} onClick={() => setShowChecks(!showChecks)}>
            {showChecks ? 'Hide rules' : 'Rules to check'}
          </Button>
        )}
        <Button variant="ghost" onClick={dismiss}>
          Done
        </Button>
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
