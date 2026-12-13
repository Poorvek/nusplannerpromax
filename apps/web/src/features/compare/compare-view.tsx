import { requirementProgress } from '@plannerpromax/curriculum';
import { buildSemesters, checkPlan, cumulativeGpa, emptyPlan, gpaTrend, suUsage, unitBreakdown, type Plan } from '@plannerpromax/domain';
import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/field';
import { issueCounts } from '@/features/plan/plan-items';
import { useCourseFacts } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { useAllPlans } from '@/lib/hooks';
import { setNewPlanOpen } from '@/lib/new-plan';
import { cn, formatGpa } from '@/lib/utils';
import { cookedMeter, type Cooked } from './cooked';
import { ONE_LINER, HeroCollapse, stageOf, useCookedHero } from './cooked-hero';
import { CookedMeter, STAGES } from './cooked-meter';
import { degreeOutcome, outcomeLines, OUTCOMES_SOURCE } from './graduate-outcomes';

const PLACEHOLDER = emptyPlan({ id: 'none', name: '', matricYear: 2025 });

interface Metrics {
  graduation: string;
  inPlan: string;
  notPlaced: number;
  gpa: string;
  suLeft: number;
  abroad: string;
  problems: number;
  cooked: Cooked | null;
  degreeId: string | null;
  planId: string;
}

function useMetrics(plan: Plan | undefined): Metrics | null {
  const p = plan ?? PLACEHOLDER;
  const curriculum = useCurriculum();
  const semesters = useMemo(() => buildSemesters(p.matricYear, p.durationYears), [p]);
  const facts = useCourseFacts(p, semesters);
  const issues = useMemo(() => checkPlan(p, semesters, facts), [p, semesters, facts]);
  if (!plan) return null;

  const req = curriculum.status === 'ready' ? requirementProgress(curriculum.data, plan) : null;
  const target = req?.total.target ?? plan.combination?.totalUnits ?? null;
  const b = unitBreakdown(plan, semesters, target, new Set(req?.unneeded));
  const used = new Set<string>();
  for (const m of plan.modules) {
    used.add(m.sem);
    Object.keys(m.split ?? {}).forEach((s) => used.add(s));
  }
  plan.slots.forEach((s) => s.sem && used.add(s.sem));
  plan.internships.forEach((i) => used.add(i.sem));
  const last = [...semesters].reverse().find((s) => used.has(s.id));
  const su = suUsage(plan, semesters);
  const label = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;
  const abroad = [
    ...plan.exchangeSems.map((s) => `${label(s)} exchange${plan.exchangeHosts[s] ? ` (${plan.exchangeHosts[s]})` : ''}`),
    ...plan.internships.map((i) => `${label(i.sem)} ${i.name || 'internship'}`),
  ];
  return {
    graduation: last ? last.label : 'No courses yet',
    inPlan: target ? `${b.done + b.thisSem + b.planned + b.toPick} of ${target}u` : `${b.done + b.thisSem + b.planned + b.toPick}u`,
    notPlaced: b.notPlaced,
    // Same projection as Home: results so far, then target grades to graduation.
    gpa: plan.hideGpa ? '' : formatGpa(gpaTrend(plan, semesters).at(-1)?.cumulative ?? cumulativeGpa(plan, semesters, 'current').gpa),
    suLeft: su.projectedExpiring + su.projectedFlexible,
    abroad: abroad.join('; ') || 'None',
    problems: issueCounts([...issues.values()].flat()).problems,
    cooked: cookedMeter(plan, semesters, facts),
    degreeId: plan.degreeId,
    planId: plan.id,
  };
}

const Lines = ({ lines }: { lines: string[] }) => (
  <span className="flex flex-col gap-0.5">
    {lines.map((l) => (
      <span key={l}>{l}</span>
    ))}
  </span>
);

interface Row {
  label: string;
  /** Plain text, also used to tell whether plans differ. */
  show: (m: Metrics) => string;
  render?: (m: Metrics, ctx: { toasterIn: boolean }) => ReactNode;
}

const COOKED_ROW: Row = {
  label: 'Cooked meter',
  show: (m) => (m.cooked ? `${m.cooked.score} ${m.cooked.semId} ${m.cooked.hours}` : ''),
  render: (m, ctx) =>
    m.cooked ? (
      <span className="flex flex-col gap-2">
        <span data-cm-slot={m.planId} className={cn('size-12 shrink-0 rounded-full', !ctx.toasterIn && 'border border-dashed border-line-dashed')}>
          {ctx.toasterIn && <CookedMeter stage={m.cooked.stage} score={m.cooked.score} hours={m.cooked.hours} size="sm" />}
        </span>
        <Lines lines={[`${m.cooked.semLabel} · ${m.cooked.hours} hrs a week`, ...m.cooked.reasons.slice(1)]} />
      </span>
    ) : (
      'Nothing planned'
    ),
};

const OUTCOMES_ROW: Row = {
  label: 'Graduate outcomes',
  show: (m) => {
    const { figures, notes } = outcomeLines(degreeOutcome(m.degreeId));
    return [...figures, ...notes].join(' ') || 'No survey data';
  },
  render: (m) => {
    const { figures, notes } = outcomeLines(degreeOutcome(m.degreeId));
    if (!figures.length && !notes.length) return <span className="text-muted">No survey data</span>;
    return (
      <span className="flex flex-col gap-1.5">
        {figures.length > 0 && <Lines lines={figures} />}
        {notes.length > 0 && (
          <span className="font-normal text-muted">
            <Lines lines={notes} />
          </span>
        )}
      </span>
    );
  },
};

const ROWS: Row[] = [
  { label: 'Graduation semester', show: (m) => m.graduation },
  { label: 'Units in plan', show: (m) => m.inPlan },
  { label: 'Not covered', show: (m) => `${m.notPlaced}u` },
  { label: 'Projected GPA', show: (m) => m.gpa },
  { label: 'S/U left', show: (m) => `${m.suLeft}u` },
  { label: 'Exchange and internships', show: (m) => m.abroad },
  { label: 'Problems', show: (m) => String(m.problems) },
  COOKED_ROW,
];

export function CompareView() {
  const all = useAllPlans();
  const hero = useCookedHero();
  const [picked, setPicked] = useState<string[]>([]);
  const chosen = [0, 1, 2].map((i) => picked[i] ?? (i < 2 ? all?.[i]?.id : undefined) ?? '');
  const planAt = (i: number) => all?.find((p) => p.id === chosen[i]);
  const plans3 = [planAt(0), planAt(1), planAt(2)];
  const m0 = useMetrics(plans3[0]);
  const m1 = useMetrics(plans3[1]);
  const m2 = useMetrics(plans3[2]);
  const columns = [m0, m1, m2].map((m, i) => ({ plan: plans3[i], m })).filter((c): c is { plan: Plan; m: Metrics } => !!c.plan && !!c.m);

  const header = (
    <header className="flex items-end justify-between gap-3">
      <div>
        <p className="m-0 mb-1 hidden text-xs font-semibold uppercase tracking-wider text-muted md:block">Plans</p>
        <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Compare plans</h1>
      </div>
      {!hero.open && !hero.flying && all && all.length > 1 && (
        <Button size="sm" onClick={hero.replay}>
          Replay
        </Button>
      )}
    </header>
  );

  if (!all) return null;
  if (all.length < 2)
    return (
      <div className="flex flex-col gap-5">
        {header}
        <Card className="flex flex-col items-start gap-3">
          <p className="m-0">Make a second plan to compare, for example with and without exchange.</p>
          <Button variant="primary" onClick={() => setNewPlanOpen(true)}>
            New plan
          </Button>
        </Card>
      </div>
    );

  const set = (i: number, id: string) => {
    const next = [...chosen];
    next[i] = id;
    setPicked(next.filter((x, n) => x || n < 2));
  };
  const cols = columns.length;
  const differs = (row: Row) => new Set(columns.map((c) => row.show(c.m))).size > 1;
  const scores = columns.map((c) => c.m.cooked?.score ?? -1);
  const top = Math.max(...scores);
  // Only call one plan the most cooked when it stands out.
  const mostCooked = top >= 0 && scores.filter((s) => s === top).length === 1 ? scores.indexOf(top) : -1;
  const degreesDiffer = new Set(columns.map((c) => c.plan.degreeId ?? '')).size > 1;
  const rows = [...ROWS.filter((r) => r.label !== 'Projected GPA' || columns.some((c) => !c.plan.hideGpa)), ...(degreesDiffer ? [OUTCOMES_ROW] : [])];
  const grid = { gridTemplateColumns: `minmax(7rem,0.8fr) repeat(${cols}, minmax(0,1fr))` };

  return (
    <div className="flex flex-col gap-5">
      {header}
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <label key={i} className="flex flex-col gap-1.5 text-[13px] font-medium">
            {i < 2 ? `Plan ${i + 1}` : 'Plan 3 (optional)'}
            <Select value={chosen[i]} onChange={(e) => set(i, e.target.value)}>
              {i === 2 && <option value="">None</option>}
              {all
                .filter((p) => p.id === chosen[i] || !chosen.includes(p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </label>
        ))}
      </div>
      <HeroCollapse open={hero.open} instant={hero.instant}>
        <section aria-label="Cooked meter" className="flex flex-col gap-3">
          <div className="flex justify-end">
            <Button size="sm" variant="primary" onClick={hero.dismiss}>
              Got it
            </Button>
          </div>
          <div className={cn('grid gap-3', cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
            {columns.map((c, i) => {
              const k = c.m.cooked;
              const end = k ? STAGES.indexOf(k.stage) : 0;
              const at = Math.min(hero.step, end);
              const done = at === end;
              return (
                <Card key={c.plan.id} className={cn('flex min-w-0 flex-col gap-3', i === mostCooked && 'ring-2 ring-bad')}>
                  <p className="m-0 min-w-0 break-words text-[13px] font-semibold text-muted">{c.plan.name}</p>
                  {k ? (
                    <>
                      <div data-cm-fig={c.plan.id}>
                        <CookedMeter stage={k.stage} score={k.score} hours={k.hours} shown={stageOf(at)} size="lg" />
                      </div>
                      <p key={at} className={cn('cm-swap m-0 text-center text-3xl font-semibold tracking-tight', at === 0 ? 'text-good' : at === 1 ? 'text-warn' : 'text-bad')}>
                        {STAGES[at]}
                      </p>
                      <p key={`l${at}`} className="cm-swap m-0 text-center text-[15px]">
                        {ONE_LINER[at]}
                      </p>
                      <div className={cn('flex flex-col gap-0.5 text-center text-[13px] transition-opacity duration-500', !done && 'opacity-0')}>
                        <span className="font-semibold">
                          {k.semLabel} · {k.hours} hrs a week
                        </span>
                        {k.reasons.slice(1).map((r) => (
                          <span key={r} className="text-muted">
                            {r}
                          </span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="m-0 text-[13px] text-muted">Nothing planned yet.</p>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      </HeroCollapse>
      <Card className="overflow-x-auto p-0">
        <div className={cn(cols === 3 ? 'min-w-[34rem]' : 'min-w-[20rem]')}>
          <div className="grid gap-3 border-b border-line px-4 py-3 text-[13px] font-semibold" style={grid}>
            <span />
            {columns.map((c) => (
              <span key={c.plan.id} className="min-w-0 break-words">
                {c.plan.name}
              </span>
            ))}
          </div>
          {rows.map((row) => {
            const diff = differs(row);
            return (
              <div key={row.label} className={cn('grid items-start gap-3 border-b border-line px-4 py-3 text-[13px] last:border-b-0', diff && 'bg-accent-soft/50')} style={grid}>
                <span className="text-muted">
                  {row.label}
                  {diff && <span className="sr-only"> (differs)</span>}
                </span>
                {columns.map((c, i) => {
                  const hot = row === COOKED_ROW && i === mostCooked;
                  return (
                    <span key={c.plan.id} className={cn('min-w-0 break-words', diff && 'font-semibold', hot && '-m-1.5 rounded-lg bg-bad-soft p-1.5')}>
                      {row.render ? row.render(c.m, { toasterIn: !hero.open && !hero.flying }) : row.show(c.m) || 'Hidden'}
                      {hot && <span className="sr-only"> (most cooked)</span>}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      </Card>
      <p className="m-0 text-xs text-muted">Highlighted rows differ between plans.</p>
      {degreesDiffer && (
        <p className="m-0 text-xs text-muted">
          {OUTCOMES_SOURCE ? (
            <a href={OUTCOMES_SOURCE} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
              Graduate Employment Survey.
            </a>
          ) : (
            'Graduate Employment Survey.'
          )}{' '}
          Fresh graduates, about 6 months after. Not a forecast.
        </p>
      )}
    </div>
  );
}
