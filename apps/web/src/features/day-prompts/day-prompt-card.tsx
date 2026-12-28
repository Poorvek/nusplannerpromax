import type { Plan, Semester } from '@plannerpromax/domain';
import { useNavigate } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { usePhoneCard } from '@/features/alerts/phone-card';
import { useFeedbackView } from '@/features/feedback/feedback-store';
import { useTourOpen } from '@/features/tour/tour-store';
import { linkTarget } from '@/features/plan/plan-items';
import { db } from '@/lib/db';
import { useOtherDialog } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { dayPrompts } from './day-prompts';
import { ResultsSheet } from './results-sheet';

/** Long enough for the page to appear first. */
const SETTLE_MS = 1_200;

/**
 * A card for what matters today: results out, or something that opens or closes. One at a time, each until dismissed.
 * It never blocks the page and waits while another dialog, feedback or the tour is open.
 * On phones it also hides under the open alert list, and the page gets room to scroll clear of it.
 */
export function DayPromptCard({ plan, semesters }: { plan: Plan; semesters: Semester[] }) {
  const navigate = useNavigate();
  const tourOpen = useTourOpen();
  // Also while picking a page to screenshot: the card would cover the button.
  const feedbackOpen = useFeedbackView() !== 'closed';
  const [settled, setSettled] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [grading, setGrading] = useState<string | null>(null);
  const dismissed = useLiveQuery(async () => JSON.parse((await db.meta.get('dayPromptsDismissed'))?.value ?? '[]') as string[], []);
  const otherDialog = useOtherDialog(settled, 'data-day-prompt');

  useEffect(() => {
    const t = setTimeout(() => setSettled(true), SETTLE_MS);
    // A tab left open overnight picks up the new day when it is looked at again.
    const look = () => document.visibilityState === 'visible' && setNow(new Date());
    document.addEventListener('visibilitychange', look);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);

  const prompts = useMemo(() => dayPrompts(plan, semesters, now), [plan, semesters, now]);
  const prompt = dismissed && prompts.find((p) => !dismissed.includes(p.key));
  const card = usePhoneCard<HTMLDivElement>(prompt);
  const sheet = grading && <ResultsSheet plan={plan} semesters={semesters} sem={grading} onClose={() => setGrading(null)} />;
  if (!prompt || !settled || tourOpen || feedbackOpen || otherDialog || grading) return sheet;

  const dismiss = () => void db.meta.put({ key: 'dayPromptsDismissed', value: JSON.stringify([...dismissed, prompt.key]) });
  const { action } = prompt;
  const act = () => {
    dismiss();
    if (!action) return;
    if ('grades' in action) setGrading(action.grades);
    else void navigate(linkTarget(action.href));
  };

  return createPortal(
    <div
      ref={card.ref}
      role="dialog"
      data-day-prompt
      aria-label={prompt.title}
      className={cn(
        'dock-notice fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] animate-sheet-up rounded-[var(--radius-card)] border border-line bg-surface p-4 pr-11 shadow-xl md:inset-x-auto md:bottom-6 md:right-6 md:w-80',
        card.hidden && 'hidden',
      )}
    >
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg text-muted hover:bg-canvas">
        <X className="size-4" aria-hidden />
      </button>
      <p className="m-0 mb-1 text-sm font-semibold">{prompt.title}</p>
      {prompt.lines.map((l) => (
        <p key={l} className="m-0 text-[13px] text-muted">
          {l}
        </p>
      ))}
      <div className="mt-3 flex gap-2">
        <Button variant="primary" onClick={act}>
          {action?.label ?? 'Close'}
        </Button>
        {action && (
          <Button variant="ghost" onClick={dismiss}>
            Not now
          </Button>
        )}
      </div>
    </div>,
    document.body,
  );
}
