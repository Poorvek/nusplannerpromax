import type { Plan } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '@/components/ui/button';
import { db } from '@/lib/db';

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** "Y1–Y2" for the years that still hold guessed courses. */
function yearRange(sems: string[]): string {
  const years = sems.map((s) => Number(/^Y(\d+)/.exec(s)?.[1] ?? 0)).filter(Boolean);
  const lo = Math.min(...years);
  const hi = Math.max(...years);
  return lo === hi ? `Y${lo}` : `Y${lo}–Y${hi}`;
}

/** Whether the reminder shows: guessed courses remain, and it was not put off in the last 7 days. */
export function showSetupReminder(plan: Plan, dismissedAt: string | undefined, now = Date.now()): boolean {
  if (!plan.modules.some((m) => m.assumed)) return false;
  return !dismissedAt || now - new Date(dismissedAt).getTime() >= WEEK;
}

/** Reminds the student to check past courses that setup filled in as guesses. Shown above page content. */
export function SetupReminder({ plan }: { plan: Plan }) {
  const dismissed = useLiveQuery(async () => (await db.meta.get('setupReminderDismissedAt'))?.value ?? '');
  if (dismissed === undefined || !showSetupReminder(plan, dismissed || undefined)) return null;
  const guessed = plan.modules.filter((m) => m.assumed).sort((a, b) => a.sem.localeCompare(b.sem));
  return (
    <div role="region" aria-label="Setup reminder" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-3 text-[13px]">
      <span className="flex flex-col gap-0.5">
        <b>
          {guessed.length} course{guessed.length === 1 ? '' : 's'} from {yearRange(guessed.map((m) => m.sem))} {guessed.length === 1 ? 'is a guess' : 'are guesses'}.
        </b>
        <span>Check {guessed.length === 1 ? 'it' : 'them'} so your progress is right.</span>
      </span>
      <span className="flex gap-2">
        <Button size="sm" onClick={() => void db.meta.put({ key: 'setupReminderDismissedAt', value: new Date().toISOString() })}>
          Later
        </Button>
        <Button asChild size="sm" variant="primary">
          <Link to="/plan" search={{ show: guessed[0]!.id }}>
            Check now
          </Link>
        </Button>
      </span>
    </div>
  );
}
