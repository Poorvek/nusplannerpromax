import { programmeById, requirementProgress } from '@plannerpromax/curriculum';
import { buildSemesters, checkPlan, cumulativeGpa, emptyPlan, gpaTrend, suUsage, unitBreakdown, type Plan } from '@plannerpromax/domain';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipToggles } from '@/components/ui/pickers';
import { issueCounts } from '@/features/plan/plan-items';
import { useCourseFacts } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { useExtras } from '@/lib/extras';
import { useActivePlan, useAllPlans } from '@/lib/hooks';
import { setNewPlanOpen } from '@/lib/new-plan';
import { cn, formatGpa } from '@/lib/utils';
import { cookedMeter, type Cooked } from './cooked';
import { CookedPopup, useCookedPopup } from './cooked-hero';
import { CookedMeter } from './cooked-meter';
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
  degreeName: string;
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
    degreeName: (curriculum.status === 'ready' && plan.degreeId ? programmeById(curriculum.data, plan.degreeId)?.name : undefined) ?? '',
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
  render?: (m: Metrics, ctx: { popupOpen: boolean }) => ReactNode;
}

const COOKED_ROW: Row = {
  label: 'Cooked meter',
  show: (m) => (m.cooked ? `${m.cooked.score} ${m.cooked.semId} ${m.cooked.hours}` : ''),
  render: (m, ctx) =>
    m.cooked ? (
      <span className="flex flex-col gap-2">
        <span data-cm-slot={m.planId} className={cn('size-12 shrink-0', ctx.popupOpen && 'invisible')}>
          <CookedMeter stage={m.cooked.stage} score={m.cooked.score} hours={m.cooked.hours} size="sm" />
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

const MAX_PLANS = 3;

export function CompareView() {
  const all = useAllPlans();
  const active = useActivePlan();
  const popup = useCookedPopup();
  const [{ cookedMeter: cookedOn, graduateOutcomes: outcomesOn }] = useExtras();
  const [picked, setPicked] = useState<string[] | null>(null);
  const activeId = active.status === 'ready' ? active.plan.id : '';
  // `all` is newest first. With more than three plans, start from the current one plus the latest others.
  const ids = new Set(all?.map((p) => p.id));
  const fallback = [...(all?.filter((p) => p.id === activeId) ?? []), ...(all?.filter((p) => p.id !== activeId) ?? [])].slice(0, MAX_PLANS).map((p) => p.id);
  const kept = picked?.filter((id) => ids.has(id)) ?? [];
  const chosen = new Set(kept.length >= 2 ? kept : fallback);
  const shown = (all ?? []).filter((p) => chosen.has(p.id));
  const m0 = useMetrics(shown[0]);
  const m1 = useMetrics(shown[1]);
  const m2 = useMetrics(shown[2]);
  const columns = [m0, m1, m2].map((m, i) => ({ plan: shown[i], m })).filter((c): c is { plan: Plan; m: Metrics } => !!c.plan && !!c.m);

  const header = (
    <header className="flex items-end justify-between gap-3">
      <div>
        <p className="m-0 mb-1 hidden text-xs font-semibold uppercase tracking-wider text-muted md:block">Plans</p>
        <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Compare plans</h1>
      </div>
      {/* Kept in place while the popup is up, so focus can come back to it. */}
      {cookedOn && all && all.length > 1 && (
        <Button size="sm" onClick={popup.replay} className={cn(popup.open && 'invisible')}>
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

  // Past the limit, the oldest pick makes room for a new one.
  const toggle = (next: string[]) => {
    if (next.length < 2) return;
    setPicked(next.slice(-MAX_PLANS));
  };
  const cols = columns.length;
  // With three plans, mark the one value that stands out from the other two. Two plans differ on most rows, so marking them all would only add noise.
  const oddOne = (row: Row) => {
    if (cols !== 3) return -1;
    const v = columns.map((c) => row.show(c.m));
    if (v[0] === v[1] && v[1] !== v[2]) return 2;
    if (v[0] === v[2] && v[0] !== v[1]) return 1;
    if (v[1] === v[2] && v[0] !== v[1]) return 0;
    return -1;
  };
  const scores = columns.map((c) => c.m.cooked?.score ?? -1);
  const top = Math.max(...scores);
  // Only call one plan the most cooked when it stands out.
  const mostCooked = top >= 0 && scores.filter((s) => s === top).length === 1 ? scores.indexOf(top) : -1;
  const degreesDiffer = new Set(columns.map((c) => c.plan.degreeId ?? '')).size > 1;
  const rows = [
    ...ROWS.filter((r) => (r.label !== 'Projected GPA' || columns.some((c) => !c.plan.hideGpa)) && (cookedOn || r !== COOKED_ROW)),
    ...(degreesDiffer && outcomesOn ? [OUTCOMES_ROW] : []),
  ];
  const odd = rows.map(oddOne);
  const anyOdd = odd.some((o) => o >= 0);
  // Header plus one grid row per metric, so each metric lines up across the cards.
  const span = rows.length + 1;

  return (
    <div className="flex flex-col gap-5">
      {header}
      {all.length > MAX_PLANS && (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-xs text-muted">Pick up to 3 plans.</p>
          <ChipToggles label="Plans to compare" options={all.map((p) => ({ value: p.id, label: p.name }))} value={columns.map((c) => c.plan.id)} onChange={toggle} />
        </div>
      )}
      {cookedOn && popup.open && <CookedPopup key={popup.run} plans={columns.map((c) => ({ id: c.plan.id, name: c.plan.name, cooked: c.m.cooked }))} onClosed={popup.close} />}
      <div className={cn('grid gap-4 md:gap-x-4 md:gap-y-0', cols === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
        {columns.map((c, i) => (
          <section
            key={c.plan.id}
            aria-label={c.plan.name}
            style={{ '--span': span } as CSSProperties}
            className="grid min-w-0 grid-rows-[auto] overflow-hidden rounded-2xl border border-line/70 bg-surface/60 shadow-sm backdrop-blur-md md:[grid-row:span_var(--span)] md:grid-rows-subgrid"
          >
            <div className="flex flex-col gap-0.5 px-5 py-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="m-0 min-w-0 break-words text-base font-semibold leading-snug tracking-tight">{c.plan.name}</h2>
                {c.plan.id === activeId && <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">Current</span>}
              </div>
              <p className="m-0 min-h-4 text-xs leading-snug text-muted">{c.m.degreeName}</p>
            </div>
            {rows.map((row, r) => {
              const diff = odd[r] === i;
              const hot = row === COOKED_ROW && i === mostCooked;
              return (
                <div key={row.label} className="flex min-w-0 flex-col gap-1 border-t border-line/60 px-5 py-3 text-[13px]">
                  <span className="text-xs text-muted">{row.label}</span>
                  <span className={cn('min-w-0 break-words font-semibold text-ink', hot && 'text-bad')}>
                    {diff && <span aria-hidden className="mr-1.5 inline-block size-1.5 rounded-full bg-accent align-middle" />}
                    {diff && <span className="sr-only">Stands out: </span>}
                    {row.render ? row.render(c.m, { popupOpen: popup.open }) : row.show(c.m) || 'Hidden'}
                    {hot && <span className="sr-only"> (most cooked)</span>}
                  </span>
                </div>
              );
            })}
          </section>
        ))}
      </div>
      {anyOdd && <p className="m-0 text-xs text-muted">A dot marks the plan that stands out.</p>}
      {degreesDiffer && outcomesOn && (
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
