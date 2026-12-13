import { loadBand, requirementProgress } from '@plannerpromax/curriculum';
import {
  checkPlan,
  cumulativeGpa,
  gpaTrend,
  planHealth,
  GRADE_POINTS,
  LETTER_GRADES,
  requiredAverage,
  semesterUnits,
  suAllowed,
  suggestSu,
  suUsage,
  underloadAllowed,
  unitBreakdown,
} from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { useCourseFacts } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { FixList, issueCounts, type FixItem } from '@/features/plan/plan-items';
import { cn, formatGpa } from '@/lib/utils';
import { GpaChart } from './gpa-chart';
import { CoursePicker } from '@/features/plan/course-picker';
import { SafetyCard } from '@/features/install/safety-card';
import { FinishSetup } from './finish-setup';
import { TimetableView } from '@/features/timetable/timetable-view';
import { UpNext } from './up-next';
import { breakdownHeadline, UnitBreakdownView } from './unit-breakdown';

const MORE_KEY = 'plannerpromax:home-more-open';

/** Used only when the plan has no degree set. */
const LOAD_MIN = 18;

/** The lowest letter grade whose grade point reaches `value`. */
function gradeFor(value: number): string {
  const fit = [...LETTER_GRADES].reverse().find((g) => g !== 'A+' && GRADE_POINTS[g] >= value - 1e-9);
  return fit ?? 'A';
}

export function Overview() {
  const { plan, semesters } = usePlan();
  const curriculum = useCurriculum();
  const facts = useCourseFacts(plan, semesters);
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
  const [picker, setPicker] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(() => localStorage.getItem(MORE_KEY) === '1');

  // Units still to be graded: everything up to the degree total that has no final result, less S/U and credit-only work:
  // CS/CU and exchange courses, exchange spaces still to map, and internships without a letter grade.
  const gradedInternship = (sem: string | null) => plan.internships.some((i) => i.sem === sem && GRADE_POINTS[i.grade as keyof typeof GRADE_POINTS] !== undefined);
  const creditOnly =
    plan.modules.filter((m) => !m.final && m.grading !== 'G').reduce((n, m) => n + m.units, 0) +
    plan.slots
      .filter(
        (x) => (x.kind === 'exchange' || (x.kind === 'internship' && !gradedInternship(x.sem))) && (x.sem === null || semesters.findIndex((s) => s.id === x.sem) >= currentIndex),
      )
      .reduce((n, x) => n + x.units, 0);
  const ungradedLeft = Math.max(0, target - units.done - su.available - creditOnly);
  const needed = requiredAverage(gpaNow, plan.targetGpa, ungradedLeft);

  const trend = gpaTrend(plan, semesters);
  // The same projection the graph ends on: results so far, then target grades to graduation.
  const projected = trend.at(-1)?.projected ? trend.at(-1)!.cumulative : null;

  const issues = useMemo(() => checkPlan(plan, semesters, facts), [plan, semesters, facts]);
  const { problems, checks } = issueCounts([...issues.values()].flat());
  const missingCore = req?.compulsory.filter((g) => g.status === 'missing').length ?? 0;
  const loadFlags = semesters.filter((s) => {
    if (s.index <= currentIndex || s.type === 3 || underloadAllowed(plan, semesters, s.id)) return false;
    const u = semesterUnits(plan, s.id) + plan.slots.filter((x) => x.sem === s.id).reduce((n, x) => n + x.units, 0);
    // A heavy semester is the student's call, so only light ones go on the to-do list; the board notes heavy ones.
    return u > 0 && u < LOAD_MIN;
  });
  const health = planHealth(plan, semesters, [...issues.values()].flat(), {
    missingCore,
    target: known,
    skipSlots: skip,
    minLoad: req && loadBand(req.degree).target < 20 ? 0 : undefined,
  });
  const courseTodo: FixItem[] = [...issues.entries()]
    .flatMap(([id, list]) => list.map((issue, n) => ({ id, issue, n })))
    .sort((a, b) => Number(b.issue.severity === 'error') - Number(a.issue.severity === 'error'))
    .map(({ id, issue, n }) => ({ key: `${id}:${n}`, severity: issue.severity, text: `${issue.code}: ${issue.message}`, href: `/plan?open=${encodeURIComponent(id)}` }));
  const todo: FixItem[] = [
    ...courseTodo,
    ...(missingCore > 0
      ? [{ key: 'core', severity: 'warning' as const, text: `${missingCore} compulsory course${missingCore > 1 ? 's' : ''} not in your plan`, href: '/requirements' }]
      : []),
    ...loadFlags.map((s) => ({ key: `load:${s.id}`, severity: 'warning' as const, text: `${s.label} is under ${LOAD_MIN} units`, href: `/plan?sem=${s.id}` })),
    ...(units.notPlaced > 0 ? [{ key: 'unplaced', severity: 'warning' as const, text: `Your plan is ${units.notPlaced}u short of your degree`, href: '/requirements' }] : []),
    ...(su.overdrawn ? [{ key: 'su', severity: 'warning' as const, text: 'S/U selections exceed your allowance', href: '/settings' }] : []),
  ];
  const hasProblem = todo.some((t) => t.severity === 'error');

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">
          {plan.name} · Now: {current?.label} ({current?.academicLabel})
        </p>
        <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">{breakdownHeadline(units)}</h1>
        {req && <p className="m-0 mt-1 text-[13px] text-muted">{req.degree.programmeName}</p>}
      </header>

      {/* One reminder at a time: keeping the plan safe first, then finishing setup. */}
      <div className="flex flex-col empty:hidden [&>*:not(:first-child)]:hidden">
        <SafetyCard plan={plan} />
        <FinishSetup plan={plan} semesters={semesters} checks={req?.degree.manualChecks ?? []} />
      </div>

      {/* One place for what needs attention, with the plan health score beside it. */}
      <div
        role="status"
        className={cn('flex flex-col gap-1 rounded-xl px-3.5 py-2.5 text-[13px]', todo.length === 0 ? 'bg-good-soft' : hasProblem ? 'bg-bad-soft' : 'bg-warn-soft')}
      >
        <div className="flex items-center justify-between gap-2">
          {todo.length === 0 ? (
            <span className="flex items-center gap-2 font-semibold text-good">
              <CheckCircle2 className="size-4" aria-hidden /> Nothing to sort out
            </span>
          ) : (
            <b>{todo.length} to sort out</b>
          )}
          <span className="shrink-0 text-muted">
            Plan health <b className={health.score >= 80 ? 'text-good' : health.score >= 50 ? 'text-warn' : 'text-bad'}>{health.score}</b>/100
          </span>
        </div>
        {todo.length > 0 && <FixList items={todo} limit={1} />}
      </div>

      {current && <UpNext plan={plan} semester={current} semesters={semesters} />}
      <TimetableView plan={plan} semesters={semesters} onAddCourse={setPicker} />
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
              <Card aria-labelledby="gpa-title" className="flex flex-col gap-4">
                <CardTitle id="gpa-title">GPA</CardTitle>
                <div className="flex flex-wrap items-end gap-x-7 gap-y-3">
                  <div>
                    <div className="text-[13px] text-muted">Current</div>
                    <b className="text-[34px] tracking-tight">{formatGpa(gpaNow.gpa)}</b>
                  </div>
                  <div>
                    <div className="text-[13px] text-muted">With target grades</div>
                    <b className="text-[34px] tracking-tight text-accent">{formatGpa(projected)}</b>
                  </div>
                </div>

                {trend.length > 0 && <GpaChart points={trend} target={plan.targetGpa} />}

                <div className="flex flex-col gap-2 rounded-xl bg-canvas p-3">
                  <label className="flex items-center justify-between gap-3 text-[13px] font-medium">
                    Target GPA
                    <Input
                      type="number"
                      min={0}
                      max={5}
                      step={0.05}
                      inputMode="decimal"
                      className="w-24"
                      defaultValue={plan.targetGpa || ''}
                      key={`${plan.id}:${plan.targetGpa}`}
                      onBlur={(e) => {
                        const v = Math.max(0, Math.min(5, Number(e.target.value) || 0));
                        if (v !== plan.targetGpa) void plans.update(plan.id, 'Set target GPA', (d) => void (d.targetGpa = v));
                      }}
                    />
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

            {plan.suTotal > 0 && (
              <Card aria-labelledby="su-title">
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
                  <p role="alert" className="mb-0 mt-2 text-[13px] font-semibold text-bad">
                    Over your allowance. See <Link to="/settings">Settings</Link>.
                  </p>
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
                            void plans.update(plan.id, 'S/U for the best projected GPA', (d) => {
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
