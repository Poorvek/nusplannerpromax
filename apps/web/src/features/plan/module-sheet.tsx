import { allocationCategories, suggestedCategory, requirementProgress } from '@plannerpromax/curriculum';
import { LETTER_GRADES, RESULT_GRADES, semesterIndex, studyYear, type Issue, type Plan, type PlanModule, type ResultGrade, type Semester } from '@plannerpromax/domain';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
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
  csu,
  suOk = true,
}: {
  plan: Plan;
  semesters: Semester[];
  module: PlanModule | null;
  issues: Issue[];
  onClose: () => void;
  onMessage: (text: string) => void;
  /** NUSMods grades this course CS/CU only. */
  csu?: boolean;
  /** The course can be S/U'd. */
  suOk?: boolean;
}) {
  const [error, setError] = useState('');
  const [allCategories, setAllCategories] = useState(false);
  const [allGrades, setAllGrades] = useState(false);
  const [gradeMode, setGradeMode] = useState<'target' | 'final' | null>(null);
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

  // Grade: a target until results are due, then the final result. Choices fit how the course is graded.
  const semAt = semesterIndex(semesters, m.sem);
  const nowAt = semesterIndex(semesters, plan.currentSem);
  const credited = m.exchange || m.grading === 'CSU' || csu === true;
  // Past semesters take a result; future ones a target. Only the current semester can switch, as its results come out.
  const thisSem = semAt === nowAt;
  const resultsDue = m.final || semAt < nowAt || (thisSem && plan.gradesOut);
  // CS/CU courses have no GPA, so no target: only a result once it can be out.
  const showFinal = credited || plan.hideGpa || resultsDue || (thisSem && gradeMode === 'final');
  const canSwitch = thisSem && !m.final && !credited && !plan.hideGpa && !plan.gradesOut;
  const fitted: ResultGrade[] = credited ? ['', 'CS', 'CU'] : ['', ...LETTER_GRADES];
  const current = m.final ? m.grade : '';
  const expanded = allGrades || !fitted.includes(current);
  const resultChoices: ResultGrade[] = expanded ? RESULT_GRADES.filter((g) => (m.exchange ? ['', 'CS', 'CU'].includes(g) : true)) : fitted;
  const moreGrades = !expanded && !m.exchange;
  const letterFinal = m.final && !credited && LETTER_GRADES.includes(m.grade as (typeof LETTER_GRADES)[number]);

  // Count towards: this course's own category, the suggested one and unrestricted electives; the rest behind More.
  const likely = [...new Set([m.category, suggested, 'UE'])].filter((id) => categories[id]);
  const categoryChoices = allCategories ? Object.keys(categories) : likely;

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
      <DialogContent
        aria-describedby="sheet-desc"
        className="outline-none"
        // Focus the sheet, not the units box, so phones don't open the keyboard.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <DialogTitle className="pr-10">
          {m.code} <span className="font-normal text-muted">{m.title}</span>
        </DialogTitle>
        <DialogDescription id="sheet-desc" className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1">
            <Input
              type="number"
              min={0}
              max={40}
              inputMode="numeric"
              aria-label="Units"
              className="h-8 w-16 px-2 text-center"
              defaultValue={m.units}
              key={`${m.id}:${m.units}`}
              onBlur={(e) => {
                const v = Math.max(0, Number(e.target.value) || 0);
                if (v !== m.units) void change(`Changed units for ${m.code}`, (x) => void (x.units = v));
              }}
            />
            units
          </label>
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
            {credited && semAt > nowAt && !m.final ? (
              <p className="m-0 text-[13px] text-muted">Graded CS/CU, so it doesn’t affect your GPA.</p>
            ) : showFinal ? (
              <ChoiceField label="Result">
                <ChipGroup
                  label={`Final result for ${m.code}`}
                  size="sm"
                  options={resultChoices.map((g) => ({ value: g, label: g || 'Not yet' }))}
                  value={m.final ? m.grade : ''}
                  onChange={(g) =>
                    void change(`Recorded result for ${m.code}`, (x) => {
                      const keepSu = x.su && LETTER_GRADES.includes(g as (typeof LETTER_GRADES)[number]);
                      recordResult(x, g);
                      if (keepSu) x.su = true;
                    })
                  }
                  more={moreGrades ? { label: 'More', onClick: () => setAllGrades(true) } : undefined}
                />
                {letterFinal && (suOk || m.su) && (
                  <label className="flex min-h-9 items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--color-accent)]"
                      checked={m.su}
                      onChange={(e) => {
                        const on = e.target.checked;
                        void change(`${on ? 'S/U' : 'Kept the grade'} for ${m.code}`, (x) => {
                          x.su = on;
                          if (x.su) x.suEligible = true;
                        });
                      }}
                    />
                    S/U this course
                  </label>
                )}
                {letterFinal && m.su && !suOk && <span className="text-xs text-warn">NUSMods doesn’t allow S/U for {m.code}.</span>}
                {canSwitch && (
                  <button type="button" className="self-start text-[13px] text-accent" onClick={() => setGradeMode('target')}>
                    Not out yet? Set a target
                  </button>
                )}
              </ChoiceField>
            ) : (
              <ChoiceField label="Target grade">
                <ChipGroup
                  label={`Target grade for ${m.code}`}
                  size="sm"
                  options={[{ value: '' as PlanModule['predicted'], label: 'None' }, ...LETTER_GRADES.map((g) => ({ value: g, label: g }))]}
                  value={m.predicted}
                  onChange={(g) => void change(`Set target for ${m.code}`, (x) => void (x.predicted = g))}
                />
                {canSwitch && (
                  <button type="button" className="self-start text-[13px] text-accent" onClick={() => setGradeMode('final')}>
                    Results out? Record the result
                  </button>
                )}
              </ChoiceField>
            )}

            <ChoiceField label="Semester">
              <SemesterPicker
                label={`Semester for ${m.code}`}
                semesters={semesters}
                value={m.split ? null : m.sem}
                fromYear={Math.min(studyYear(plan.currentSem), studyYear(m.sem))}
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

            <ChoiceField label="Count towards" hint={allCategories ? 'Minors and second majors are tracked separately. Degree units count once.' : undefined}>
              <ChipGroup
                label="Count towards"
                size="sm"
                options={categoryChoices.map((id) => ({
                  value: id,
                  label: id === suggested && id !== m.category ? `${categories[id] ?? id} (suggested)` : (categories[id] ?? id),
                }))}
                value={m.category}
                onChange={(next) =>
                  void change(`Changed category for ${m.code}`, (x) => {
                    x.category = next;
                  })
                }
                more={categoryChoices.length < Object.keys(categories).length ? { label: 'More', onClick: () => setAllCategories(true) } : undefined}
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
