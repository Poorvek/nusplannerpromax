import { requirementProgress } from '@plannerpromax/curriculum';
import {
  cumulativeGpa,
  gpaTrend,
  GRADE_POINTS,
  isRejected,
  LETTER_GRADES,
  requiredAverage,
  resultSemester,
  studyYear,
  suAllowed,
  suggestSu,
  suUsage,
  unitBreakdown,
} from '@plannerpromax/domain';
import { Link, useRouterState } from '@tanstack/react-router';
import { ArrowRight, ChevronDown, Minus, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { savePlan, toast } from '@/components/toaster';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { useCourseFacts } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { useLandOn } from '@/lib/hooks';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { formatGpa } from '@/lib/utils';
import { GpaChart } from './gpa-chart';
import { CountUp, useRevealOnce } from './gpa-motion';
import { useFestive } from '@/features/festive/festive-decor';
import { CoursePicker } from '@/features/plan/course-picker';
import { SafetyCard } from '@/features/install/safety-card';
import { FinishSetup } from './finish-setup';
import { TimetableView } from '@/features/timetable/timetable-view';
import { UpNext } from './up-next';
import { breakdownHeadline, UnitBreakdownView } from './unit-breakdown';

const stepBtn = 'grid size-10 place-items-center rounded-[9px] border border-line-strong bg-surface text-ink hover:bg-canvas sm:size-9';
const MORE_KEY = 'plannerpromax:home-more-open';

/** The lowest letter grade whose grade point reaches `value`. */
function gradeFor(value: number): string {
  const fit = [...LETTER_GRADES].reverse().find((g) => g !== 'A+' && GRADE_POINTS[g] >= value - 1e-9);
  return fit ?? 'A';
}

export function Overview() {
  const { plan, semesters } = usePlan();
  const curriculum = useCurriculum();
  const facts = useCourseFacts(plan, semesters);
  const festive = useFestive();
  const req = useMemo(() => (curriculum.status === 'ready' ? requirementProgress(curriculum.data, plan) : null), [curriculum, plan]);
  // Medicine and Dentistry publish no unit total: measure against the plan itself.
  const known = req?.total.target ?? plan.combination?.totalUnits ?? null;
  const current = semesters.find((s) => s.id === plan.currentSem);
  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  const skip = useMemo(() => new Set(req?.unneeded), [req]);
  const units = unitBreakdown(plan, semesters, known, skip);
  const target = known ?? units.done + units.thisSem + units.planned + units.toPick;
  const gpaNow = cumulativeGpa(plan, semesters, 'current');
  const su = suUsage(plan, semesters);
  // NUSMods says which courses allow S/U; without it, NUS's default rule by level applies.
  const canSu = (code: string) => suAllowed(code, facts(code));
  const suBest = useMemo(() => suggestSu(plan, semesters, (m) => canSu(m.code)), [plan, semesters, facts]);
  const suGuessed = suBest.picks.some((m) => facts(m.code)?.su === undefined);
  // S/U choices that can still change: earlier academic years are settled.
  const suChosen = plan.modules.filter((m) => m.su && m.grading === 'G' && studyYear(resultSemester(m, semesters)) >= studyYear(plan.currentSem));
  const [picker, setPicker] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(() => localStorage.getItem(MORE_KEY) === '1');

  // Reminders land on a card here: /#su unfolds the section first, /#timetable-Y2S2 shows that semester.
  const hash = useRouterState({ select: (s) => s.location.hash });
  const toSu = hash === 'su';
  const timetableSem = /^timetable-(\w+)$/.exec(hash)?.[1];
  useEffect(() => {
    if (toSu) setMoreOpen(true);
  }, [toSu]);
  useLandOn(toSu ? 'su' : timetableSem ? 'timetable' : '', !toSu || moreOpen);

  // Units still to be graded: everything up to the degree total that has no final result, less S/U and credit-only work:
  // CS/CU and exchange courses, exchange spaces still to map, and internships without a letter grade.
  const gradedInternship = (sem: string | null) => plan.internships.some((i) => i.sem === sem && GRADE_POINTS[i.grade as keyof typeof GRADE_POINTS] !== undefined);
  const creditOnly =
    plan.modules.filter((m) => !m.final && m.grading !== 'G' && !isRejected(m)).reduce((n, m) => n + m.units, 0) +
    plan.slots
      .filter(
        (x) => (x.kind === 'exchange' || (x.kind === 'internship' && !gradedInternship(x.sem))) && (x.sem === null || semesters.findIndex((s) => s.id === x.sem) >= currentIndex),
      )
      .reduce((n, x) => n + x.units, 0);
  const ungradedLeft = Math.max(0, target - units.done - su.available - creditOnly);
  const needed = requiredAverage(gpaNow, plan.targetGpa, ungradedLeft);

  const trend = gpaTrend(plan, semesters);
  const [gpaRef, gpaSeen] = useRevealOnce();
  const setTarget = (raw: number) => {
    const v = Math.max(0, Math.min(5, Number(raw.toFixed(2)) || 0));
    if (v !== plan.targetGpa) void savePlan(plan.id, 'Set target GPA', (d) => void (d.targetGpa = v));
  };
  // The same projection the graph ends on: results so far, then target grades to graduation.
  const projected = trend.at(-1)?.projected ? trend.at(-1)!.cumulative : null;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">
          {plan.name} · Now: {current?.label} ({current?.academicLabel})
        </p>
        <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">{breakdownHeadline(units)}</h1>
        {req && <p className="m-0 mt-1 text-[13px] text-muted">{req.degree.programmeName}</p>}
        {festive && <p className="m-0 mt-1 text-[13px] font-semibold text-muted">{festive.greeting}</p>}
      </header>

      {/* One reminder at a time: keeping the plan safe first, then finishing setup. */}
      <div className="flex flex-col empty:hidden [&>*:not(:first-child)]:hidden">
        <SafetyCard plan={plan} />
        <FinishSetup plan={plan} semesters={semesters} checks={req?.degree.manualChecks ?? []} />
      </div>

      {/* On desktop the alert pill at the top shows these; phones keep the card. */}
      {current && <UpNext plan={plan} semester={current} semesters={semesters} className="md:hidden" />}
      <div id="timetable" tabIndex={-1} className="scroll-mt-20 outline-none">
        <TimetableView plan={plan} semesters={semesters} openSem={timetableSem} onAddCourse={setPicker} />
      </div>
      <CoursePicker
        plan={plan}
        semesters={semesters}
        facts={facts}
        open={picker !== null}
        onOpenChange={(o) => !o && setPicker(null)}
        initialSem={picker ?? undefined}
        slot={null}
      />

      {/* Progress, GPA and S/U stay folded until wanted; the fold remembers. */}
      <details
        open={moreOpen}
        onToggle={(e) => {
          const open = e.currentTarget.open;
          localStorage.setItem(MORE_KEY, open ? '1' : '0');
          setMoreOpen(open);
        }}
        className="group flex flex-col"
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          {plan.hideGpa ? 'Degree progress' : 'Progress and GPA'}
          {!moreOpen && !plan.hideGpa && gpaNow.gpa !== null && <span className="font-normal text-muted">· GPA {formatGpa(gpaNow.gpa)}</span>}
        </summary>
        <div className="mt-3 flex flex-col gap-5">
          <Card aria-labelledby="progress-title" className="flex flex-col gap-3.5">
            <div className="flex flex-wrap justify-between gap-2">
              <CardTitle id="progress-title">Degree progress</CardTitle>
              <span className="text-muted">{known ? `${known}u total` : 'No fixed unit total'}</span>
            </div>
            <UnitBreakdownView b={units} />
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            {!plan.hideGpa && (
              <Card ref={gpaRef} aria-labelledby="gpa-title" className="flex flex-col gap-4">
                <CardTitle id="gpa-title">GPA</CardTitle>
                <div className="flex flex-wrap items-end gap-x-7 gap-y-3">
                  <div>
                    <div className="text-[13px] text-muted">Current</div>
                    <b className="text-[34px] tracking-tight">
                      <CountUp value={gpaNow.gpa} play={gpaSeen} />
                    </b>
                  </div>
                  <div>
                    <div className="text-[13px] text-muted">With target grades</div>
                    <b className="text-[34px] tracking-tight text-accent">
                      <CountUp value={projected} play={gpaSeen} />
                    </b>
                  </div>
                </div>

                {trend.length > 0 && <GpaChart points={trend} target={plan.targetGpa} play={gpaSeen} />}

                <div className="flex flex-col gap-2 rounded-xl bg-canvas p-3">
                  <label className="flex items-center justify-between gap-3 text-[13px] font-medium">
                    Target GPA
                    <span className="flex items-center gap-1">
                      <button type="button" aria-label="Lower target GPA" className={stepBtn} onClick={() => setTarget(Math.round((plan.targetGpa || 4) * 10 - 1) / 10)}>
                        <Minus size={14} aria-hidden />
                      </button>
                      <Input
                        type="text"
                        inputMode="decimal"
                        aria-label="Target GPA"
                        placeholder="None"
                        className="w-16 text-center tabular-nums"
                        defaultValue={plan.targetGpa || ''}
                        key={`${plan.id}:${plan.targetGpa}`}
                        onBlur={(e) => setTarget(Number(e.target.value))}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      />
                      <button type="button" aria-label="Raise target GPA" className={stepBtn} onClick={() => setTarget(Math.round((plan.targetGpa || 4) * 10 + 1) / 10)}>
                        <Plus size={14} aria-hidden />
                      </button>
                    </span>
                  </label>
                  {plan.targetGpa > 0 && (
                    <p className="m-0 text-[13px]">
                      {needed === null
                        ? 'No graded units left.'
                        : needed > 5
                          ? `Out of reach with ${ungradedLeft} graded units left.`
                          : needed <= 0
                            ? 'Already secured.'
                            : `Average ${needed.toFixed(2)} (about ${gradeFor(needed)}) over your remaining ${ungradedLeft} graded units.`}
                    </p>
                  )}
                </div>
              </Card>
            )}

            {(plan.suTotal > 0 || su.overdrawn) && (
              <Card id="su" tabIndex={-1} aria-labelledby="su-title" className="scroll-mt-20">
                <CardTitle id="su-title" className="mb-3">
                  S/U allowance
                </CardTitle>
                <div className="flex items-baseline gap-1.5">
                  <b className="text-[34px]">{su.available}</b>
                  <span className="text-muted">units left</span>
                </div>
                <p className="mb-0 mt-3 text-[13px] text-muted">
                  {su.used} used · {su.planned} planned
                  {su.inWindow ? ` · ${su.expiringLeft} expire after Year ${su.windowYears}` : ''}
                </p>
                {su.overdrawn && (
                  <div role="alert" className="mt-2 flex flex-col gap-1 text-[13px]">
                    <p className="m-0 font-semibold text-bad">Over your allowance.</p>
                    {suChosen.length > 0 && (
                      <ul className="m-0 flex list-none flex-col gap-1 p-0">
                        {suChosen.map((m) => (
                          <li key={m.id} className="flex items-center justify-between gap-2">
                            <span>
                              <b>{m.code}</b> <span className="text-muted">{m.units}u</span>
                            </span>
                            {m.grade === 'S' || m.grade === 'U' ? (
                              // Recorded as S or U, so there is no letter grade to go back to: enter one first.
                              <Button asChild size="sm">
                                <Link to="/plan" search={{ show: m.id, open: m.id }} aria-label={`Enter the grade for ${m.code}`}>
                                  Enter grade
                                </Link>
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                aria-label={`Keep the grade for ${m.code}`}
                                onClick={() =>
                                  void plans
                                    .update(plan.id, `Kept the grade for ${m.code}`, (d) => void (d.modules.find((x) => x.id === m.id)!.su = false))
                                    .catch((e: Error) => toast(e.message, { undo: false }))
                                }
                              >
                                Keep grade
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="m-0 text-muted">
                      Allowance wrong? Change it in <Link to="/settings">Settings</Link>.
                    </p>
                  </div>
                )}
                {!plan.hideGpa && su.projectedExpiring + su.projectedFlexible > 0 && (
                  <div className="mt-4 flex flex-col gap-2 rounded-xl bg-canvas p-3">
                    <p className="m-0 text-[13px] font-medium">Best use of what's left</p>
                    {suBest.picks.length === 0 ? (
                      <>
                        <p className="m-0 text-[13px] text-muted">
                          {suBest.targeted === 0
                            ? 'No graded course this academic year has a grade or target yet.'
                            : suBest.eligible === 0
                              ? 'None of your courses with target grades allow S/U.'
                              : 'Your grades and targets are at or above your GPA, so S/U won’t help.'}
                        </p>
                        <p className="m-0 text-xs text-muted">Courses from earlier academic years can no longer be S/U'd.</p>
                      </>
                    ) : (
                      <>
                        <ul className="m-0 flex list-none flex-col gap-1 p-0">
                          {suBest.picks.map((m) => (
                            <li key={m.id} className="flex items-center justify-between gap-2 text-[13px]">
                              <span className="font-medium">{m.code}</span>
                              <span className="text-muted">
                                {m.final ? `Got ${m.grade}` : `Target ${m.predicted}`} · {m.units}u
                              </span>
                            </li>
                          ))}
                        </ul>
                        <p className="m-0 text-[13px]">
                          Projected GPA {formatGpa(suBest.before)} → <b className="text-accent">{formatGpa(suBest.after)}</b>
                        </p>
                        {suGuessed && <p className="m-0 text-xs text-muted">Check on NUSMods that each course allows S/U.</p>}
                        <Button
                          size="sm"
                          className="self-start"
                          onClick={() =>
                            void savePlan(plan.id, 'S/U for the best projected GPA', (d) => {
                              for (const m of d.modules)
                                if (suBest.picks.some((p) => p.id === m.id)) {
                                  m.su = true;
                                  m.suEligible = true;
                                }
                            })
                          }
                        >
                          S/U these
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}
