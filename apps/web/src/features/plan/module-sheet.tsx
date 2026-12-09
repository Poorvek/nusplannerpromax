import { allocationCategories, suggestedCategory, requirementProgress } from '@plannerpromax/curriculum';
import { LETTER_GRADES, RESULT_GRADES, type Issue, type Plan, type PlanModule, type Semester } from '@plannerpromax/domain';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField, SemesterPicker } from '@/components/ui/pickers';
import { useCurriculum } from '@/lib/curriculum';
import { plans } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { GuessBadge, IssueMark, PlacementBadge, recordResult } from './plan-items';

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
  const curriculum = useCurriculum();
  const data = curriculum.status === 'ready' ? curriculum.data : null;
  if (!m) return null;
  const categories = allocationCategories(data, plan);
  const suggested = suggestedCategory(data, plan, m.code);
  const matches = data
    ? (requirementProgress(data, plan)
        ?.parts.filter((p) => [...p.groups, ...p.baskets].some((g) => g.matched.includes(m.code)))
        .map((p) => `${p.kind}: ${p.name}`) ?? [])
    : [];
  const programmes = [...new Set([...m.programmes, ...matches])];

  const change = async (reason: string, edit: (x: PlanModule) => void) => {
    try {
      await plans.update(plan.id, reason, (draft) => {
        const target = draft.modules.find((x) => x.id === m.id);
        if (target) {
          edit(target);
          delete target.assumed; // any edit means the student has looked at it
        }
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
          <PlacementBadge m={m} showManual />
          <GuessBadge m={m} />
          {programmes.map((p) => (
            <Badge key={p}>{p}</Badge>
          ))}
        </DialogDescription>

        <div className="mt-4 flex flex-col gap-4">
          {issues.length > 0 && (
            <ul role="alert" className="m-0 flex list-none flex-col gap-1.5 rounded-xl bg-canvas p-3 text-[13px]">
              {issues.map((i) => (
                <li key={i.message} className={cn('flex items-start gap-2', i.severity === 'error' ? 'text-bad' : 'text-warn')}>
                  <IssueMark severity={i.severity} className="mt-0.5" />
                  <span>
                    <b>{i.severity === 'error' ? 'Problem: ' : 'Check: '}</b>
                    {i.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {m.assumed && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line-strong p-3 text-[13px]">
              <span className="text-muted">We guessed you took this here.</span>
              <Button onClick={() => void change(`Confirmed ${m.code}`, () => {})}>
                <Check aria-hidden /> Looks right
              </Button>
            </div>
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

          <div className="flex flex-col gap-4">
            <ChoiceField label="Count towards" hint={'Matching minors and second majors are tracked separately.\nDegree units count once.'}>
              <ChipGroup
                label="Count towards"
                size="sm"
                options={Object.entries(categories).map(([id, label]) => ({ value: id, label }))}
                value={m.category}
                onChange={(next) =>
                  void change(`Changed category for ${m.code}`, (x) => {
                    x.category = next;
                  })
                }
              />
            </ChoiceField>
            {suggested !== m.category && suggested !== 'UE' && (
              <Button
                onClick={() =>
                  void change(`Applied suggested category for ${m.code}`, (x) => {
                    x.category = suggested;
                  })
                }
              >
                Use suggested category: {categories[suggested] ?? suggested}
              </Button>
            )}
            <ChoiceField label="Semester">
              <SemesterPicker
                label={`Semester for ${m.code}`}
                semesters={semesters}
                value={m.split ? null : m.sem}
                onChange={(id) =>
                  void change(`Moved ${m.code}`, (x) => {
                    x.sem = id;
                    x.placement = 'manual';
                    x.placementNote = '';
                    x.split = null;
                  })
                }
              />
            </ChoiceField>
            {m.alternatives.some((c) => !plan.modules.some((x) => x.code === c)) && (
              <ChoiceField label="Swap for an alternative">
                <ChipGroup
                  label={`Alternatives to ${m.code}`}
                  size="sm"
                  options={m.alternatives.filter((c) => !plan.modules.some((x) => x.code === c)).map((c) => ({ value: c, label: c }))}
                  value={null}
                  onChange={(next) => {
                    void change(`Swapped ${m.code} for ${next}`, (x) => {
                      x.alternatives = [x.code, ...x.alternatives.filter((c) => c !== next)];
                      x.code = next;
                      x.title = '';
                    });
                    onMessage(`Swapped ${m.code} for ${next}.`);
                    onClose();
                  }}
                />
              </ChoiceField>
            )}
            {!m.final && !plan.hideGpa && (
              <ChoiceField label="Target grade">
                <ChipGroup
                  label={`Target grade for ${m.code}`}
                  size="sm"
                  options={[{ value: '' as PlanModule['predicted'], label: 'None' }, ...LETTER_GRADES.filter((g) => g !== 'A+').map((g) => ({ value: g, label: g }))]}
                  value={m.predicted}
                  onChange={(g) => void change(`Set target for ${m.code}`, (x) => void (x.predicted = g))}
                />
              </ChoiceField>
            )}
            <ChoiceField label="Final result">
              <ChipGroup
                label={`Final result for ${m.code}`}
                size="sm"
                options={RESULT_GRADES.filter((g) => (m.exchange ? ['', 'CS', 'CU'].includes(g) : true)).map((g) => ({ value: g, label: g || 'Not yet' }))}
                value={m.final ? m.grade : ''}
                onChange={(g) => void change(`Recorded result for ${m.code}`, (x) => recordResult(x, g))}
              />
            </ChoiceField>
            <Field label="Units">
              <Input
                type="number"
                min={0}
                max={40}
                inputMode="numeric"
                defaultValue={m.units}
                onBlur={(e) => void change(`Changed units for ${m.code}`, (x) => void (x.units = Math.max(0, Number(e.target.value) || 0)))}
              />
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
