import { requirementProgress } from '@plannerpromax/curriculum';
import { checkPlan, cumulativeGpa, planHealth, GRADE_POINTS, LETTER_GRADES, requiredAverage, semesterGpa, semesterUnits, suUsage, unitBreakdown } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { useCourseFacts } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { FixButton, FixList, IssueMark, issueCounts, type FixItem } from '@/features/plan/plan-items';
import { cn, formatGpa } from '@/lib/utils';
import { CoursePicker } from '@/features/plan/course-picker';
import { SafetyCard } from '@/features/install/safety-card';
import { TimetableView } from '@/features/timetable/timetable-view';
import { PlanHealthCard } from './plan-health-card';
import { UpNext } from './up-next';
import { breakdownHeadline, UnitBreakdownView } from './unit-breakdown';

/** Used only when the plan has no degree set. */
const FALLBACK_TARGET_UNITS = 160;
const LOAD_MIN = 18;
const LOAD_MAX = 23;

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
  const target = req?.total.target ?? plan.combination?.totalUnits ?? FALLBACK_TARGET_UNITS;
  const current = semesters.find((s) => s.id === plan.currentSem);
  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  const units = unitBreakdown(plan, semesters, target);
  const gpaNow = cumulativeGpa(plan, semesters, 'current');
  const gpaProjected = cumulativeGpa(plan, semesters, 'projected');
  const su = suUsage(plan, semesters);
  const [picker, setPicker] = useState<string | null>(null);

  // Units still to be graded: everything up to the degree total that has no final result, less S/U and credit-only work.
  const ungradedLeft = Math.max(0, target - units.done - su.available - plan.modules.filter((m) => !m.final && m.grading !== 'G').reduce((n, m) => n + m.units, 0));
  const needed = requiredAverage(gpaNow, plan.targetGpa, ungradedLeft);

  const trend = semesters
    .filter((s) => s.index <= currentIndex)
    .map((s) => ({ s, gpa: semesterGpa(plan, semesters, s.id, 'current') }))
    .filter((x) => x.gpa !== null);

  const issues = useMemo(() => checkPlan(plan, semesters, facts), [plan, semesters, facts]);
  const { problems, checks } = issueCounts([...issues.values()].flat());
  const missingCore = req?.compulsory.filter((g) => g.status === 'missing').length ?? 0;
  const loadFlags = semesters.filter((s) => {
    if (s.index < currentIndex || s.type === 3 || plan.exchangeSems.includes(s.id) || plan.internships.some((i) => i.sem === s.id)) return false;
    const u = semesterUnits(plan, s.id) + plan.slots.filter((x) => x.sem === s.id).reduce((n, x) => n + x.units, 0);
    return u > 0 && (u < LOAD_MIN || u > LOAD_MAX);
  });
  const health = planHealth(plan, semesters, [...issues.values()].flat(), { missingCore, target });
  const courseTodo: FixItem[] = [...issues.entries()]
    .flatMap(([id, list]) => list.map((issue, n) => ({ id, issue, n })))
    .sort((a, b) => Number(b.issue.severity === 'error') - Number(a.issue.severity === 'error'))
    .map(({ id, issue, n }) => ({ key: `${id}:${n}`, severity: issue.severity, text: `${issue.code}: ${issue.message}`, href: `/plan?open=${encodeURIComponent(id)}` }));
  const todo: FixItem[] = [
    ...courseTodo,
    ...(missingCore > 0 ? [{ key: 'core', severity: 'warning' as const, text: `${missingCore} compulsory course${missingCore > 1 ? 's' : ''} not in your plan`, href: '/requirements' }] : []),
    ...loadFlags.map((s) => ({ key: `load:${s.id}`, severity: 'warning' as const, text: `${s.label} is outside ${LOAD_MIN} to ${LOAD_MAX} units`, href: `/plan?sem=${s.id}` })),
    ...(units.notPlaced > 0 ? [{ key: 'unplaced', severity: 'warning' as const, text: `${units.notPlaced}u not placed yet`, href: '/plan?tray=1' }] : []),
    ...(su.overdrawn ? [{ key: 'su', severity: 'warning' as const, text: 'S/U selections exceed your allowance', href: '/settings' }] : []),
  ];
  const hasProblem = todo.some((t) => t.severity === 'error');

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">
          {plan.name} · Now: {current?.label} ({current?.academicLabel})
        </p>
        <h1 className="m-0 text-2xl font-semibold tracking-tight md:text-[28px]">{breakdownHeadline(units)}</h1>
        {req && <p className="m-0 mt-1 text-[13px] text-muted">{req.degree.programmeName}</p>}
      </header>

      <SafetyCard plan={plan} />

      {todo.length > 0 && (
        <div role="status" className={cn('flex flex-col gap-1 rounded-xl px-3.5 py-2.5 text-[13px]', hasProblem ? 'bg-bad-soft' : 'bg-warn-soft')}>
          <b>{todo.length} to sort out</b>
          <FixList items={todo} limit={1} />
        </div>
      )}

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

      <Card aria-labelledby="progress-title" className="flex flex-col gap-3.5">
        <div className="flex flex-wrap justify-between gap-2">
          <CardTitle id="progress-title">Degree progress</CardTitle>
          <span className="text-muted">{target}u total</span>
        </div>
        <UnitBreakdownView b={units} />
      </Card>

      <PlanHealthCard health={health} />

      <Card aria-labelledby="todo-title">
        <CardTitle id="todo-title" className="mb-2">
          To sort out
        </CardTitle>
        {todo.length === 0 ? (
          <p className="m-0 flex items-center gap-2 text-[13px] text-good">
            <CheckCircle2 className="size-4" aria-hidden /> Nothing right now.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {todo.map((t) => (
              <li key={t.key} className="flex min-h-11 items-center gap-2.5 border-b border-line py-1 text-[13px] last:border-0">
                <IssueMark severity={t.severity} />
                <span className="flex-1">{t.text}</span>
                <FixButton item={t} />
              </li>
            ))}
          </ul>
        )}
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
                <b className="text-[34px] tracking-tight text-accent">{formatGpa(gpaProjected.gpa)}</b>
              </div>
            </div>

            {trend.length > 0 && (
              <figure className="m-0">
                <figcaption className="mb-2 text-[13px] text-muted">By semester</figcaption>
                <div className="flex h-24 items-end gap-2" role="img" aria-label={trend.map((t) => `${t.s.label} ${formatGpa(t.gpa)}`).join(', ')}>
                  {trend.map((t) => (
                    <div key={t.s.id} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                      <span className="text-[11px] font-semibold">{formatGpa(t.gpa)}</span>
                      <div className="w-full max-w-10 rounded-t bg-ink" style={{ height: `${((t.gpa ?? 0) / 5) * 64}px` }} />
                      <span className="truncate text-[11px] text-muted">{t.s.label.replace('Sem ', 'S').replace(' ', '')}</span>
                    </div>
                  ))}
                </div>
              </figure>
            )}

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
                  key={plan.id}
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
        </Card>
      </div>
    </div>
  );
}
