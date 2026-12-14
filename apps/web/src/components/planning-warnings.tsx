import { planningWarnings, type PlanningSelection } from '@plannerpromax/curriculum';
import type { Plan } from '@plannerpromax/domain';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { plans } from '@/lib/plans';
import { Button } from './ui/button';

/** These warnings stay visible across navigation and reloads until explicitly acknowledged. */
export function PlanningWarnings({
  selection,
  acknowledged = [],
  onAcknowledge,
}: {
  selection: PlanningSelection;
  acknowledged?: readonly string[];
  onAcknowledge: (id: string) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const warnings = planningWarnings(selection).filter((w) => !acknowledged.includes(w.id));
  if (!warnings.length) return null;

  async function acknowledge(id: string) {
    setBusy(id);
    setError('');
    try {
      await onAcknowledge(id);
    } catch {
      setError('Could not save your acknowledgement. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {warnings.map((w) => (
        <section key={w.id} role="alert" aria-label={w.title} className="flex flex-col gap-2 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-[13px] text-warn">
          <h2 className="m-0 flex items-start gap-2 text-sm font-semibold">
            <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden />
            {w.title}
          </h2>
          <p className="m-0">{w.detail}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" disabled={busy !== null} onClick={() => void acknowledge(w.id)}>
              {busy === w.id ? 'Saving…' : 'I understand'}
            </Button>
            {w.source && (
              <a href={w.source} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Official NUS source
              </a>
            )}
          </div>
        </section>
      ))}
      {error && (
        <p role="alert" className="m-0 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

export function PlanPlanningWarnings({ plan }: { plan: Plan }) {
  return (
    <PlanningWarnings
      selection={plan}
      acknowledged={plan.acknowledgedWarnings}
      onAcknowledge={async (id) => {
        await plans.update(plan.id, 'Acknowledged planning limitation', (draft) => {
          draft.acknowledgedWarnings = [...new Set([...(draft.acknowledgedWarnings ?? []), id])].slice(-100);
        });
      }}
    />
  );
}
