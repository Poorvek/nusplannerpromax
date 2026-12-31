import { useEffect, useState } from 'react';
import { PlanValidationError, plans } from '@/lib/plans';
import { cn } from '@/lib/utils';

type Action = { label: string; run: () => void };
type Toast = { id: number; text: string; undo: boolean; action?: Action };
let listener: ((t: Toast) => void) | null = null;
/** A note sent while no page is there to show it, as during setup. The next page shows it. */
let waiting: Toast | null = null;
let next = 0;

/** Shows a short note at the bottom of the screen, with Undo for the last plan change, or a button of its own. */
export function toast(text: string, { undo = true, action }: { undo?: boolean; action?: Action } = {}): void {
  const note = { id: ++next, text, undo: undo && !action, action };
  if (listener) listener(note);
  else waiting = note;
}

/** Says how something went, when there is nothing to undo. */
export const note = (text: string) => toast(text, { undo: false });

/** After a backup is opened. Offers the settings it replaced. */
export function toastImported(name: string, undoSettings?: () => Promise<void>): void {
  toast(`Imported “${name}”${undoSettings ? ' and its settings' : ''}. Switched to it.`, {
    undo: false,
    // Reload, since some views read their setting only when they open.
    action: undoSettings && { label: 'Keep my settings', run: () => void undoSettings().then(() => location.reload()) },
  });
}

const notSaved = (e: unknown) => toast(`Not saved. ${(e as Error).message}`, { undo: false });

/** `plans.update` for callers with nowhere of their own to show an error. Resolves to whether it saved. */
export function savePlan(...args: Parameters<typeof plans.update>): Promise<boolean> {
  return plans.update(...args).then(
    () => true,
    (e) => (notSaved(e), false),
  );
}

/** For a save nothing caught. Only an invalid plan is reported: other failures, such as the network, are not about saving. */
export function toastInvalidPlan(e: PromiseRejectionEvent): void {
  if (e.reason instanceof PlanValidationError) notSaved(e.reason);
}

export function Toaster({ planId }: { planId: string }) {
  const [current, setCurrent] = useState<Toast | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    listener = (t) => {
      setCurrent(t);
      setShown(true);
    };
    if (waiting) listener(waiting);
    waiting = null;
    return () => {
      listener = null;
    };
  }, []);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(false), current?.action || (current?.text.length ?? 0) > 80 ? 10_000 : 5000);
    return () => clearTimeout(t);
  }, [shown, current]);

  async function undo() {
    const reason = await plans.undo(planId);
    setCurrent({ id: ++next, text: reason ? `Undid: ${reason}.` : 'Nothing to undo.', undo: false });
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'dock-notice fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] md:bottom-6 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-xl bg-ink px-4 py-3 text-[13px] text-canvas shadow-lg transition-[transform,opacity] duration-300 ease-out',
        // Fades where it is. Sliding out past the edge left its black there, and Safari tinted its bottom bar with it.
        shown ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0',
      )}
    >
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{current?.text}</span>
      {current?.undo && (
        <button type="button" onClick={() => void undo()} className="min-h-9 shrink-0 font-semibold text-accent-soft hover:underline">
          Undo
        </button>
      )}
      {current?.action && (
        <button
          type="button"
          onClick={() => {
            current.action!.run();
            setShown(false);
          }}
          className="min-h-9 shrink-0 font-semibold text-accent-soft hover:underline"
        >
          {current.action.label}
        </button>
      )}
    </div>
  );
}
