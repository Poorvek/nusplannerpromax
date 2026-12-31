import { Link } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTourOpen } from '@/features/tour/tour-store';
import { db } from '@/lib/db';
import { LATEST_RELEASE, RELEASE_NOTICE_ID } from './releases';

/** A browser-wide notice that stays until dismissed or its release notes are opened. */
export function ReleaseNotice() {
  const touring = useTourOpen();
  const due = useLiveQuery(async () => (await db.meta.get('releaseNoticeSeen'))?.value !== RELEASE_NOTICE_ID, []);

  if (!due || touring) return null;

  return (
    <aside aria-label="App update" className="relative rounded-[var(--radius-card)] border border-accent/30 bg-surface p-4 pr-14">
      <button
        type="button"
        onClick={() => void db.meta.put({ key: 'releaseNoticeSeen', value: RELEASE_NOTICE_ID })}
        aria-label="Dismiss update notification"
        className="absolute right-1 top-1 grid size-11 place-items-center rounded-lg text-muted hover:bg-canvas"
      >
        <X className="size-4" aria-hidden />
      </button>
      <p className="m-0 flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4 shrink-0 text-accent" aria-hidden /> What’s new in {LATEST_RELEASE.version}
      </p>
      <p className="m-0 mt-1 text-[13px] text-muted">Your planner has new features:</p>
      <ul className="my-2 list-disc space-y-1 pl-5 text-[13px] marker:text-accent">
        {LATEST_RELEASE.changes.map((change) => (
          <li key={change}>{change}</li>
        ))}
      </ul>
      <Button asChild size="sm" variant="soft">
        <Link to="/settings" hash="whats-new">
          View what’s new
        </Link>
      </Button>
      <p className="m-0 mt-1 text-xs text-muted">Settings → Help → What’s new</p>
    </aside>
  );
}
