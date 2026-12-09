import { LETTER_GRADES, RESULT_GRADES, type Issue, type Plan, type PlanModule, type Semester } from '@plannermax/domain';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { plans } from '@/lib/plans';
import { PlacementBadge } from './plan-items';

/** Everything about one module in one place: why it is here, problems, and the edits students make most. */
export function ModuleSheet({
  plan,
  semesters,
  module: m,
  issues,
  onClose,
  onMessage,
}: {
  plan: Plan;
  semesters: Semester[];
  module: PlanModule | null;
  issues: Issue[];
  onClose: () => void;
  onMessage: (text: string) => void;
}) {
  const [error, setError] = useState('');
  if (!m) return null;

  const change = async (reason: string, edit: (x: PlanModule) => void) => {
    try {
      await plans.update(plan.id, reason, (draft) => {
        const target = draft.modules.find((x) => x.id === m.id);
        if (target) edit(target);
      });
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby="sheet-desc">
        <DialogTitle className="pr-10">
          {m.code} <span className="font-normal text-muted">{m.title}</span>
        </DialogTitle>
        <DialogDescription id="sheet-desc" className="flex flex-wrap items-center gap-2">
          <span>
            {m.units} units · counts as {m.category}
          </span>
          <PlacementBadge m={m} />
          {m.programmes.map((p) => (
            <Badge key={p}>{p}</Badge>
          ))}
        </DialogDescription>

        <div className="mt-4 flex flex-col gap-4">
          {issues.length > 0 && (
            <ul role="alert" className="m-0 flex flex-col gap-1 rounded-xl bg-bad-soft py-3 pl-8 pr-4 text-[13px] text-bad">
              {issues.map((i) => (
                <li key={i.message}>{i.message}</li>
              ))}
            </ul>
          )}
          {m.placementNote && (
            <p className="m-0 text-[13px] text-muted">
              {m.placementNote}{' '}
              {m.placementSource && (
                <a href={m.placementSource} target="_blank" rel="noreferrer">
                  Source
                </a>
              )}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Semester">
              <Select
                value={m.sem}
                onChange={(e) =>
                  void change(`Moved ${m.code}`, (x) => {
                    x.sem = e.target.value;
                    x.placement = 'manual';
                    x.placementNote = '';
                    x.split = null;
                  })
                }
              >
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} · {s.academicLabel}
                  </option>
                ))}
              </Select>
            </Field>
            {m.alternatives.length > 0 && (
              <Field label="Swap for an alternative">
                <Select
                  value=""
                  onChange={(e) => {
                    const next = e.target.value;
                    if (!next) return;
                    void change(`Swapped ${m.code} for ${next}`, (x) => {
                      x.alternatives = [x.code, ...x.alternatives.filter((c) => c !== next)];
                      x.code = next;
                      x.title = '';
                    });
                    onMessage(`Swapped ${m.code} for ${next}. Open it to check the details.`);
                    onClose();
                  }}
                >
                  <option value="">Choose...</option>
                  {m.alternatives
                    .filter((c) => !plan.modules.some((x) => x.code === c))
                    .map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                </Select>
              </Field>
            )}
            {!m.final && (
              <Field label="Target grade">
                <Select value={m.predicted} onChange={(e) => void change(`Set target for ${m.code}`, (x) => void (x.predicted = e.target.value as PlanModule['predicted']))}>
                  <option value="">None</option>
                  {LETTER_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Final result">
              <Select
                value={m.final ? m.grade : ''}
                onChange={(e) =>
                  void change(`Recorded result for ${m.code}`, (x) => {
                    const g = e.target.value as PlanModule['grade'];
                    x.grade = g;
                    x.final = g !== '';
                    x.su = g === 'S' || g === 'U';
                    if (x.su) x.suEligible = true;
                    if (g === 'CS' || g === 'CU') x.grading = x.exchange ? 'EXCH' : 'CSU';
                  })
                }
              >
                {RESULT_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g || 'Not yet'}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Units">
              <Input type="number" min={0} max={40} inputMode="numeric" defaultValue={m.units} onBlur={(e) => void change(`Changed units for ${m.code}`, (x) => void (x.units = Math.max(0, Number(e.target.value) || 0)))} />
            </Field>
          </div>

          {error && (
            <p role="alert" className="m-0 text-[13px] font-semibold text-bad">
              {error}
            </p>
          )}

          <div className="flex justify-between gap-2 border-t border-line pt-4">
            <Button
              variant="danger"
              onClick={() =>
                void plans
                  .update(plan.id, `Removed ${m.code}`, (draft) => {
                    draft.modules = draft.modules.filter((x) => x.id !== m.id);
                  })
                  .then(() => {
                    onMessage(`Removed ${m.code}. Undo is available.`);
                    onClose();
                  })
              }
            >
              <Trash2 aria-hidden /> Remove
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
