import { requirementProgress } from '@plannerpromax/curriculum';
import { buildSemesters, checkPlan, cumulativeGpa, emptyPlan, gpaTrend, suUsage, unitBreakdown, type Plan } from '@plannerpromax/domain';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/field';
import { issueCounts } from '@/features/plan/plan-items';
import { useCourseFacts } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { useAllPlans } from '@/lib/hooks';
import { setNewPlanOpen } from '@/lib/new-plan';
import { cn, formatGpa } from '@/lib/utils';

const PLACEHOLDER = emptyPlan({ id: 'none', name: '', matricYear: 2025 });

interface Metrics {
  graduation: string;
  inPlan: string;
  notPlaced: number;
  gpa: string;
  suLeft: number;
  abroad: string;
  problems: number;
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
  };
}

const ROWS: { label: string; show: (m: Metrics) => string }[] = [
  { label: 'Graduation semester', show: (m) => m.graduation },
  { label: 'Units in plan', show: (m) => m.inPlan },
  { label: 'Not covered', show: (m) => `${m.notPlaced}u` },
  { label: 'Projected GPA', show: (m) => m.gpa },
  { label: 'S/U left', show: (m) => `${m.suLeft}u` },
  { label: 'Exchange and internships', show: (m) => m.abroad },
  { label: 'Problems', show: (m) => String(m.problems) },
];

export function CompareView() {
  const all = useAllPlans();
  const [picked, setPicked] = useState<string[]>([]);
  const chosen = [0, 1, 2].map((i) => picked[i] ?? (i < 2 ? all?.[i]?.id : undefined) ?? '');
  const planAt = (i: number) => all?.find((p) => p.id === chosen[i]);
  const plans3 = [planAt(0), planAt(1), planAt(2)];
  const m0 = useMetrics(plans3[0]);
  const m1 = useMetrics(plans3[1]);
  const m2 = useMetrics(plans3[2]);
  const columns = [m0, m1, m2].map((m, i) => ({ plan: plans3[i], m })).filter((c): c is { plan: Plan; m: Metrics } => !!c.plan && !!c.m);

  const header = (
    <header>
      <p className="m-0 mb-1 hidden text-xs font-semibold uppercase tracking-wider text-muted md:block">Plans</p>
      <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Compare plans</h1>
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
  const differs = (row: (typeof ROWS)[number]) => new Set(columns.map((c) => row.show(c.m))).size > 1;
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
          {ROWS.filter((r) => r.label !== 'Projected GPA' || columns.some((c) => !c.plan.hideGpa)).map((row) => {
            const diff = differs(row);
            return (
              <div key={row.label} className={cn('grid items-start gap-3 border-b border-line px-4 py-3 text-[13px] last:border-b-0', diff && 'bg-accent-soft/50')} style={grid}>
                <span className="text-muted">
                  {row.label}
                  {diff && <span className="sr-only"> (differs)</span>}
                </span>
                {columns.map((c) => (
                  <span key={c.plan.id} className={cn('min-w-0 break-words', diff && 'font-semibold')}>
                    {row.show(c.m) || 'Hidden'}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </Card>
      <p className="m-0 text-xs text-muted">Highlighted rows differ between plans.</p>
    </div>
  );
}
