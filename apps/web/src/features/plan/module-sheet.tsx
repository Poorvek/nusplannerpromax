import { ResidentialCourseNote } from '@/components/residential-course-note';
import { allocationCategories, courseInfo, suggestedCategory, requirementProgress } from '@plannerpromax/curriculum';
import {
  BEFORE_NUS,
  fillOpenSpace,
  LETTER_GRADES,
  placeCourse,
  recordTaken,
  RESULT_GRADES,
  SPECIAL_RESULTS,
  isFailed,
  isSpecialResult,
  semesterIndex,
  takenOf,
  type Issue,
  type Plan,
  type PlanModule,
  type ResultGrade,
  type Semester,
} from '@plannerpromax/domain';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { savePlan } from '@/components/toaster';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { categoryChoice, ChipGroup, ChoiceField, SemesterPicker } from '@/components/ui/pickers';
import { useCurriculum } from '@/lib/curriculum';
import { getModule } from '@/lib/nusmods';
import { useCourseFacts } from '@/lib/course-facts';
import { plans } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { TakenAt } from './course-picker';
import { CoursePicker } from './course-picker';
import { GuessBadge, IssueMark, PlacementBadge, recordResult } from './plan-items';
import { PlacementNote } from './placement-note';
import { metPrereqs, PrereqTree } from './prereq-tree';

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
  const facts = useCourseFacts(plan, semesters, m?.code);
  const [replacing, setReplacing] = useState(false);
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
  const failed = isFailed(m);
  const again = plan.modules.some((x) => x.id !== m.id && x.code === m.code);
  const programmes = [...new Set([...m.programmes, ...matches])];

  // Grade: a target until results are due, then the final result. Choices fit how the course is graded.
  const semAt = semesterIndex(semesters, m.sem);
  const nowAt = semesterIndex(semesters, plan.currentSem);
  const credited = m.exchange || m.grading === 'CSU' || csu === true;
  // A graded course keeps a target until its result is recorded, as results come out after the semester ends.
  // Started semesters can switch; past ones open on Result, future ones only take a target.
  // CS/CU courses have no GPA, so no target: only a result.
  const resultsLikely = semAt < nowAt || (semAt === nowAt && plan.gradesOut);
  const canSwitch = semAt <= nowAt && !m.final && !credited && !plan.hideGpa;
  const mode = gradeMode ?? (resultsLikely ? 'final' : 'target');
  const showFinal = credited || plan.hideGpa || m.final || (canSwitch && mode === 'final');
  const fitted: ResultGrade[] = credited ? ['', 'CS', 'CU'] : ['', ...LETTER_GRADES];
  const current = m.grade;
  const expanded = allGrades || !fitted.includes(current);
  const resultChoices: ResultGrade[] = expanded ? RESULT_GRADES.filter((g) => (m.exchange ? ['', 'CS', 'CU', 'W'].includes(g) : true)) : fitted;
  const moreGrades = !expanded;
  const letterFinal = m.final && !credited && LETTER_GRADES.includes(m.grade as (typeof LETTER_GRADES)[number]);
  // S/U applies to a letter grade that is in, or one still to come. Degrees without S/U only see it on a course already marked.
  const canSu = (plan.suTotal > 0 || m.su) && m.grading === 'G' && !credited && (letterFinal || !m.final);

  // Count towards: this course's own category, the suggested one and unrestricted electives; the rest behind More.
  const likely = [...new Set([m.category, suggested, 'UE'])].filter((id) => categories[id]);
  const categoryChoices = allCategories ? Object.keys(categories) : likely;

  const change = async (reason: string, edit: (x: PlanModule, draft: Plan) => void) => {
    try {
      await plans.update(plan.id, reason, (draft) => {
        const target = draft.modules.find((x) => x.id === m.id);
        if (target) {
          edit(target, draft);
          delete target.assumed; // any edit means the student has looked at it
        }
      });
      setError('');
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  /** The new course takes this one's place: its own title and units, and no grade or S/U from the old one. */
  const swap = async (next: string) => {
    const year = Number(semesters.find((s) => s.id === m.sem)?.nusmodsYear.slice(0, 4) ?? plan.matricYear);
    const known = data ? courseInfo(data, next, year) : undefined;
    const live = await getModule(year, next).catch(() => null);
    const csu = /satisfactory/i.test(live?.value.gradingBasisDescription ?? '');
    const ok = await change(`Swapped ${m.code} for ${next}`, (x, d) => {
      const replaced = { code: x.code, category: x.category };
      x.alternatives = [x.code, ...x.alternatives.filter((c) => c !== next)];
      const title = live?.value.title ?? known?.t ?? '';
      Object.assign(x, { code: next, title, units: live?.value.moduleCredit ?? known?.u ?? x.units, grade: '', final: false, predicted: '', su: false, suEligible: false });
      if (!x.exchange) x.grading = csu ? 'CSU' : 'G';
      // a space the new course now fills goes, as when adding it; the course stays in the same requirement
      fillOpenSpace(d, x, semesters, replaced);
      x.category = replaced.category;
    });
    if (!ok) return;
    onMessage(`Swapped ${m.code} for ${next}.`);
    onClose();
  };

  const drawn = issues.some((i) => i.tree && i.kind !== 'coreq');
  const met = !drawn && !m.final ? metPrereqs(plan, semesters, m.code, m.sem, facts) : null;

  if (replacing) return <CoursePicker plan={plan} semesters={semesters} facts={facts} open initialSem={m.sem} replacing={m} onOpenChange={(open) => !open && onClose()} />;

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
        <ResidentialCourseNote code={m.code} />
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
                  <div className="min-w-0 flex-1">
                    <b>{i.severity === 'error' ? 'Problem: ' : 'Check: '}</b>
                    {i.brief ?? i.message}
                    <PrereqTree issue={i} className="mt-2" />
                  </div>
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
          <PlacementNote m={m} semLabel={semesters.find((x) => x.id === m.sem)?.label ?? ''} hideAfter={drawn || Boolean(met)} />
          {met && <PrereqTree issue={{ code: m.code, kind: 'prereq', tree: met }} />}

          <div className="flex flex-col gap-4">
            {canSwitch && (
              <ChipGroup
                label={`Grade to set for ${m.code}`}
                size="sm"
                options={[
                  { value: 'target', label: 'Target' },
                  { value: 'final', label: 'Result' },
                ]}
                value={mode}
                onChange={setGradeMode}
              />
            )}
            {m.sem === BEFORE_NUS ? (
              <p className="m-0 text-[13px] text-muted">Exempted, so it earns units and doesn’t affect your GPA.</p>
            ) : credited && semAt > nowAt && !m.final ? (
              <p className="m-0 text-[13px] text-muted">Graded CS/CU, so it doesn’t affect your GPA.</p>
            ) : showFinal ? (
              <ChoiceField label="Result">
                <ChipGroup
                  label={`Final result for ${m.code}`}
                  size="sm"
                  options={resultChoices.map((g) => ({ value: g, label: isSpecialResult(g) ? SPECIAL_RESULTS[g] : g || 'Not yet' }))}
                  value={m.grade}
                  onChange={(g) => void change(`Recorded result for ${m.code}`, (x) => recordResult(x, g))}
                  more={moreGrades ? { label: 'More', onClick: () => setAllGrades(true) } : undefined}
                />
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
              </ChoiceField>
            )}

            {canSu &&
              (suOk || m.su ? (
                <ChoiceField label="S/U" hint={m.su && !suOk ? `NUSMods doesn’t allow S/U for ${m.code}.` : undefined}>
                  <ChipGroup
                    label={`S/U for ${m.code}`}
                    size="sm"
                    options={[
                      { value: 'keep', label: letterFinal && !plan.hideGpa ? `Keep ${m.grade}` : 'Keep grade' },
                      { value: 'su', label: letterFinal ? 'S/U it' : 'Plan to S/U' },
                    ]}
                    value={m.su ? 'su' : 'keep'}
                    onChange={(v) =>
                      void change(`${v === 'su' ? 'S/U' : 'Kept the grade'} for ${m.code}`, (x) => {
                        x.su = v === 'su';
                        if (x.su) x.suEligible = true;
                      })
                    }
                  />
                </ChoiceField>
              ) : (
                <p className="m-0 text-[13px] text-muted">{m.code} can’t be S/U’d.</p>
              ))}

            <ChoiceField label="Semester">
              <SemesterPicker
                label={`Semester for ${m.code}`}
                semesters={semesters}
                value={m.split ? null : m.sem}
                beforeNus
                onChange={(id) => void change(`Moved ${m.code}`, (x) => placeCourse(x, id, plan.exchangeSems, plan.exchangeHosts))}
              />
            </ChoiceField>

            {m.sem !== BEFORE_NUS && (
              <ChoiceField label="Where do you take it?" hint={m.exchange ? undefined : 'Exchange courses are graded CS/CU.'}>
                <TakenAt
                  value={takenOf(m)}
                  sem={m.sem}
                  exchangeSems={plan.exchangeSems}
                  onChange={(t, sem) =>
                    (t !== takenOf(m) || sem !== m.sem) && void change(`${m.code} taken ${t === 'nus' ? 'at NUS' : 'on exchange'}`, (x, d) => recordTaken(d, x, t, sem))
                  }
                />
              </ChoiceField>
            )}

            <ChoiceField label="Count towards" hint={allCategories ? 'Minors and second majors are tracked separately. Degree units count once.' : undefined}>
              <ChipGroup
                label="Count towards"
                size="sm"
                options={categoryChoices.map((id) => {
                  const c = categoryChoice(id, categories[id] ?? id);
                  return id === suggested && id !== m.category ? { ...c, label: `${c.label} (suggested)` } : c;
                })}
                value={m.category}
                onChange={(next) =>
                  void change(`Changed category for ${m.code}`, (x) => {
                    x.category = next;
                  })
                }
                more={categoryChoices.length < Object.keys(categories).length ? { label: 'More', onClick: () => setAllCategories(true) } : undefined}
              />
            </ChoiceField>

            {m.sem !== BEFORE_NUS && <Button onClick={() => setReplacing(true)}>Replace course</Button>}

            {!again && failed && <p className="m-0 text-[13px] text-muted">Taking it again? Add {m.code} to a later semester.</p>}

            {m.alternatives.some((c) => !plan.modules.some((x) => x.code === c)) && (
              <ChoiceField label="Swap for an alternative">
                <ChipGroup
                  label={`Alternatives to ${m.code}`}
                  size="sm"
                  options={m.alternatives.filter((c) => !plan.modules.some((x) => x.code === c)).map((c) => ({ value: c, label: c }))}
                  value={null}
                  onChange={(next) => void swap(next)}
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
                void savePlan(plan.id, `Removed ${m.code}`, (draft) => {
                  draft.modules = draft.modules.filter((x) => x.id !== m.id);
                }).then((saved) => {
                  if (!saved) return;
                  onMessage(`Removed ${m.code}.`);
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
