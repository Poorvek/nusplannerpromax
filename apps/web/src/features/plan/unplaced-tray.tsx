import type { Plan, Semester } from '@plannerpromax/domain';
import { useState } from 'react';
import { Card, CardTitle } from '@/components/ui/card';
import { SemesterPicker } from '@/components/ui/pickers';
import { plans } from '@/lib/plans';
import { useUnneededSlots } from '@/lib/unneeded';
import { Draggable, justDragged } from './board-dnd';
import { SlotRow } from './plan-items';

/**
 * Requirement spaces with no semester yet. They still count; only when is undecided. Tap one to choose a course for it, or "Place" to give it a semester
 * (on the board it can also be dragged into one). Renders nothing when there are none.
 */
export function UnplacedTray({
  plan,
  semesters,
  onPick,
  onMessage,
  draggable,
}: {
  plan: Plan;
  semesters: Semester[];
  onPick: (slotId: string) => void;
  onMessage: (m: string) => void;
  draggable?: boolean;
}) {
  const [placing, setPlacing] = useState<string | null>(null);
  const unneeded = useUnneededSlots();
  const slots = plan.slots.filter((s) => s.sem === null && !unneeded.has(s.id));
  if (slots.length === 0) return null;
  const units = slots.reduce((n, s) => n + s.units, 0);
  async function place(id: string, sem: string) {
    const slot = plan.slots.find((s) => s.id === id);
    if (!slot) return;
    await plans.update(plan.id, `Placed ${slot.label}`, (d) => {
      const x = d.slots.find((y) => y.id === id);
      if (x) x.sem = sem;
    });
    setPlacing(null);
    onMessage(`Placed ${slot.label} in ${semesters.find((s) => s.id === sem)?.label ?? sem}.`);
  }

  return (
    <Card aria-labelledby="unplaced-title" className="flex flex-col gap-2 border-dashed p-3 sm:p-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <CardTitle id="unplaced-title">Still to schedule</CardTitle>
          <span className="text-[13px] text-muted">{units}u</span>
        </div>
        <p className="m-0 whitespace-pre-line text-[13px] text-muted">
          {[
            'You still need these for your degree.',
            'No semester has room for them yet.',
            draggable ? 'Drag one into a semester, or tap Place.' : 'Tap Place to choose a semester.',
          ].join('\n')}
        </p>
      </div>
      <ul className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2">
        {slots.map((s) => {
          const row = <SlotRow slot={s} onPick={() => !justDragged() && onPick(s.id)} />;
          return (
            <li key={s.id} className="flex flex-col gap-1.5">
              <div className="flex items-stretch gap-1.5">
                <div className="min-w-0 flex-1">{draggable ? <Draggable id={`slot:${s.id}`}>{row}</Draggable> : row}</div>
                <button
                  type="button"
                  aria-expanded={placing === s.id}
                  onClick={() => setPlacing(placing === s.id ? null : s.id)}
                  className="min-h-11 shrink-0 rounded-[10px] border border-line-strong bg-surface px-3 text-[13px] font-medium hover:border-accent hover:text-accent"
                >
                  Place
                </button>
              </div>
              {placing === s.id && (
                <div className="rounded-[10px] border border-line bg-canvas p-2.5">
                  <SemesterPicker label={`Semester for ${s.label}`} semesters={semesters} value={null} onChange={(id) => void place(s.id, id)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
