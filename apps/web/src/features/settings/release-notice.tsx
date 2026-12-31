import { Link } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTourOpen } from '@/features/tour/tour-store';
import { db } from '@/lib/db';
import { LATEST_RELEASE, markReleaseSeen, RELEASE_NOTICE_ID } from './releases';

/** A browser-wide notice that stays until dismissed or its release notes are opened. */
export function ReleaseNotice() {
  const touring = useTourOpen();
  const due = useLiveQuery(async () => (await db.meta.get('releaseNoticeSeen'))?.value !== RELEASE_NOTICE_ID, []);

  if (!due || touring) return null;

  return (
    <aside aria-label="App update" className="flex items-center gap-2 rounded-[var(--radius-card)] border border-accent/30 bg-surface py-1 pl-4 pr-1">
      <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
      <p className="m-0 min-w-0 flex-1 text-sm font-semibold">What’s new in {LATEST_RELEASE.version}</p>
      <Button asChild size="sm" variant="soft">
        <Link to="/settings" hash="whats-new" aria-label="See what’s new">
          See
        </Link>
      </Button>
      <button
        type="button"
        onClick={() => void markReleaseSeen()}
        aria-label="Dismiss update notification"
        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas"
      >
        <X className="size-4" aria-hidden />
      </button>
    </aside>
  );
}
