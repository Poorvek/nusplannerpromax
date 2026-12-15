import { useLiveQuery } from 'dexie-react-hooks';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useTourOpen } from '@/features/tour/tour-store';
import { db } from '@/lib/db';
import { openFeedback, useFeedbackView } from './feedback-store';
import { feedbackPromptDue } from './prompt-rules';

/** How long someone is on the page before the prompt slides in. */
const SETTLE_MS = 15_000;

/**
 * A small card in the corner asking for feedback, at most once a week, until feedback is sent.
 * It never blocks the page and waits while another dialog or the tour is open.
 */
export function FeedbackPrompt() {
  const tourOpen = useTourOpen();
  const sheetOpen = useFeedbackView() !== 'closed';
  const [settled, setSettled] = useState(false);
  const due = useLiveQuery(async () => {
    const [sent, dismissed] = await db.meta.bulkGet(['feedbackSentAt', 'feedbackPromptDismissedAt']);
    // The oldest plan says when this person started using the app.
    const firstUsedAt = (await db.plans.toArray()).map((p) => p.createdAt).sort()[0];
    return feedbackPromptDue({ sentAt: sent?.value, dismissedAt: dismissed?.value, firstUsedAt }, Date.now());
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(t);
  }, []);

  // Waits for another popup to close rather than stacking on top of it.
  const [otherDialog, setOtherDialog] = useState(false);
  useEffect(() => {
    if (!settled) return;
    const check = () => setOtherDialog(document.querySelector('[role="dialog"]:not([data-feedback-ui])') !== null);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true });
    return () => observer.disconnect();
  }, [settled]);

  if (!due || !settled || tourOpen || sheetOpen || otherDialog || !navigator.onLine) return null;

  const later = () => void db.meta.put({ key: 'feedbackPromptDismissedAt', value: new Date().toISOString() });
  const give = () => {
    later();
    openFeedback();
  };

  return (
    <aside
      data-feedback-ui
      aria-label="Feedback"
      className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] animate-sheet-up rounded-[var(--radius-card)] border border-line bg-surface p-4 pr-11 shadow-xl md:inset-x-auto md:bottom-6 md:right-6 md:w-72"
    >
      <button type="button" onClick={later} aria-label="Dismiss" className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg text-muted hover:bg-canvas">
        <X className="size-4" aria-hidden />
      </button>
      <p className="m-0 text-sm font-semibold">How's the planner working for you?</p>
      <p className="m-0 mt-1 text-[13px] text-muted">Takes a minute.</p>
      <p className="m-0 text-[13px] text-muted">It helps us fix what's wrong.</p>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" onClick={give}>
          Give feedback
        </Button>
        <Button variant="ghost" onClick={later}>
          Not now
        </Button>
      </div>
    </aside>
  );
}
