import type { Plan, Semester } from '@plannerpromax/domain';
import { Bell } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AlertStack } from './alert-stack';
import { alertId, useAlerts, useDismissed } from './use-alerts';

/**
 * The plan's alerts, worked out once for the whole app. Gives the shell a bell for the phone top bar
 * and the pill stack: centred at the top on desktop, at the top of the page on phones, so it covers no controls.
 */
export function PlanAlerts({ plan, semesters, children }: { plan: Plan; semesters: Semester[]; children: (bell: ReactNode, stack: ReactNode) => ReactNode }) {
  const { items, health } = useAlerts(plan, semesters);
  const { dismissed, dismiss, restore } = useDismissed(plan.id);
  const [open, setOpen] = useState(false);
  const shown = items.filter((i) => !dismissed.has(alertId(i)));
  const hidden = items.length - shown.length;

  const bell =
    items.length > 0 ? (
      <button
        type="button"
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
      health={health}
      dismissedCount={hidden}
      open={open}
      onOpenChange={setOpen}
      onDismiss={(i) => dismiss(alertId(i))}
      onRestore={restore}
      className="mx-4 mt-3 sm:mx-5 md:mx-auto md:-mt-9 md:mb-3 md:w-[340px]"
    />
  );
  return <>{children(bell, stack)}</>;
}
