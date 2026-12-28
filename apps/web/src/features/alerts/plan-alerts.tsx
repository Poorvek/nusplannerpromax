import { useAlertHover } from './use-alert-hover';
import type { Plan, Semester } from '@plannerpromax/domain';
import { Bell } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useUpNext } from '@/features/overview/up-next';
import { useExtras } from '@/lib/extras';
import { useMedia } from '@/lib/hooks';
import { AlertStack } from './alert-stack';
import { alertId, useAlerts, useDismissed } from './use-alerts';

/** How long a new alert stays open on its own before folding back into the pill. */
const PEEK_MS = 4000;

/**
 * The plan's alerts, worked out once for the whole app. Gives the shell a bell for the phone top bar
 * and the slim pill at the start of the strip at the top on desktop, so neither covers or moves anything.
 * A new alert opens the list for a moment; ones already seen stay folded.
 * Not on phones, where the list would cover the page: the count on the bell goes up instead.
 * On Home it is a dynamic island: it also cycles through the next key date and exam.
 */
export function PlanAlerts({ plan, semesters, home, children }: { plan: Plan; semesters: Semester[]; home: boolean; children: (bell: ReactNode, stack: ReactNode) => ReactNode }) {
  const [{ homeHighlights }] = useExtras();
  const { items, health } = useAlerts(plan, semesters);
  const upNext = useUpNext(plan, semesters.find((s) => s.id === plan.currentSem) ?? semesters[0]!, semesters);
  const { dismissed, dismiss, restore } = useDismissed(plan.id);
  const phone = useMedia('(max-width: 767px)');
  const [open, setOpenState] = useState(false);
  const shown = items.filter((i) => !dismissed.has(alertId(i)));
  const hidden = items.length - shown.length;

  const peek = useRef<number | undefined>(undefined);
  // Any open or close by the student cancels a pending auto-fold.
  const setOpen = useCallback((next: boolean | ((o: boolean) => boolean)) => {
    window.clearTimeout(peek.current);
    setOpenState(next);
  }, []);
  const ids = shown.map(alertId).join('\n');
  useEffect(() => {
    const key = `plannerpromax:seen-alerts:${plan.id}`;
    const seen = new Set((localStorage.getItem(key) ?? '').split('\n'));
    const now = ids ? ids.split('\n') : [];
    const fresh = now.filter((id) => !seen.has(id));
    if (fresh.length === 0) return;
    // Kept as a running list: alerts fill in over a moment while the plan loads, and none should pop twice.
    localStorage.setItem(key, [...seen, ...fresh].filter(Boolean).slice(-200).join('\n'));
    if (phone) return;
    setOpenState(true);
    peek.current = window.setTimeout(() => setOpenState(false), PEEK_MS);
  }, [ids, plan.id, phone]);
  useEffect(() => () => window.clearTimeout(peek.current), []);

  // The compact bell sits outside the dropdown. Allow the pointer to cross the gap.
  const bellHover = useAlertHover(open, setOpen, false);
  const bell =
    items.length > 0 ? (
      <button
        type="button"
        data-alerts-toggle
        {...bellHover}
        onClick={() => setOpen((o) => !o)}
        aria-label={`${shown.length} to sort out`}
        aria-expanded={open}
        className="relative flex size-11 items-center justify-center rounded-[9px] text-ink hover:bg-line/60"
      >
        <Bell className="size-5" aria-hidden />
        {shown.length > 0 && (
          <span
            className={`absolute right-1.5 top-1.5 min-w-4 rounded-full px-1 text-center text-[10px] font-bold leading-4 text-white ${shown.some((i) => i.severity === 'error') ? 'bg-bad' : 'bg-warn'}`}
          >
            {shown.length}
          </span>
        )}
      </button>
    ) : null;

  const stack = (
    <AlertStack
      items={shown}
      info={home && homeHighlights ? upNext : []}
      health={health}
      dismissedCount={hidden}
      open={open}
      onOpenChange={setOpen}
      onDismiss={(i) => dismiss(alertId(i))}
      onRestore={restore}
      className="date-pill md:relative md:min-w-0"
    />
  );
  return <>{children(bell, stack)}</>;
}
