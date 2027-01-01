import {
  degreeCheck,
  requirementProgress,
  type AdditionalKind,
  type BasketLine,
  type GroupLine,
  type ItemStatus,
  type ProgrammeProgress,
  type UnitLine,
} from '@plannerpromax/curriculum';
import { isRejected, semesterLoad, unitBreakdown, type Plan, type PlanModule, type Semester, type Slot } from '@plannerpromax/domain';
import { Link, useRouterState } from '@tanstack/react-router';
import { CheckCircle2, ChevronDown, ChevronRight, Circle, CircleDashed, ExternalLink, Plus } from 'lucide-react';
import type { ModuleSummary } from '@plannerpromax/nusmods';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RemoveProgrammeDialog } from './remove-programme-dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CourseLink, useCourseInPlan } from '@/components/course-link';
import { Card, CardTitle } from '@/components/ui/card';
import { BreakdownBar, UnitBreakdownView } from '@/features/overview/unit-breakdown';
import { CoursePicker } from '@/features/plan/course-picker';
import { filterContext, requirementFilters, type CategoryFilter } from '@/features/plan/course-filter';
import { useCourseFacts } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { useLandOn } from '@/lib/hooks';
import { getModuleList } from '@/lib/nusmods';
import { usePlan } from '@/lib/plan-context';
import { cn } from '@/lib/utils';
import { MajorBaskets } from './major-baskets';
import { CheckBadge } from './check-badge';
import { OpenRequirementRow, type OpenRequirement } from './open-requirement';
import { stillNeeded, SwapElectives, swappableElectives } from './swap-electives';

const STATUS: Record<ItemStatus, { icon: typeof Circle; label: string; className: string }> = {
  done: { icon: CheckCircle2, label: 'Done', className: 'text-good' },
  planned: { icon: Circle, label: 'Planned', className: 'text-accent' },
  missing: { icon: CircleDashed, label: 'Not in plan', className: 'text-bad' },
};

function StatusIcon({ status }: { status: ItemStatus }) {
  const s = STATUS[status];
  return (
    <span className={cn('inline-flex shrink-0', s.className)} title={s.label}>
      <s.icon className="size-[18px]" aria-hidden />
      <span className="sr-only">{s.label}</span>
    </span>
  );
}

/** Builds a temporary pick space so the course picker limits its choice to a requirement's courses. */
function pickFor(label: string, codes: string[], programme: string, category = 'UE', units = 4): Slot {
  return { id: `req-${label}`, sem: null, units, category, label, detail: '', programme, codes, kind: 'basket' };
}

/** The first regular semester from now on with room left, so a quick add lands somewhere sensible. */
function nextOpenSem(plan: Plan, semesters: Semester[]): string {
  const from = semesters.findIndex((s) => s.id === plan.currentSem);
  const open = semesters.filter(
    (s) =>
      s.index >= from &&
      s.type !== 3 &&
      !plan.exchangeSems.includes(s.id) &&
      !plan.internships.some((i) => i.sem === s.id) &&
      semesterLoad(plan, s.id) + plan.slots.filter((x) => x.sem === s.id).reduce((n, x) => n + x.units, 0) < 20,
  );
  return (open[0] ?? semesters.find((s) => s.id === plan.currentSem) ?? semesters[0]!).id;
}

export function RequirementsView() {
  const { plan, semesters } = usePlan();
  const facts = useCourseFacts(plan, semesters);
  const curriculum = useCurriculum();
  const [removing, setRemoving] = useState<{ kind: AdditionalKind; id: string } | null>(null);
  const [picking, setPicking] = useState<{ slot: Slot; filters?: CategoryFilter[]; replacing?: PlanModule } | null>(null);
  const setPick = (slot: Slot) => setPicking({ slot });
  const ctx = useMemo(() => filterContext(curriculum.status === 'ready' ? curriculum.data : null, plan), [curriculum, plan]);
  const progress = useMemo(() => (curriculum.status === 'ready' ? requirementProgress(curriculum.data, plan) : null), [curriculum, plan]);
  // Alerts land on the card that fixes them: /requirements#core or #to-choose.
  useLandOn(useRouterState({ select: (s) => s.location.hash }), progress !== null);
  // NUSMods course list for the courses that count towards each requirement.
  const year =
    plan.matricYear +
    Math.floor(
      Math.max(
        0,
        semesters.findIndex((s) => s.id === plan.currentSem),
      ) / 3,
    );
  const [list, setList] = useState<ModuleSummary[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    getModuleList(year)
      .then(({ value }) => !cancelled && setList(value))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [year]);

  const header = (
    <header>
      <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Degree requirements</p>
      <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">{progress ? progress.degree.programmeName : 'Degree requirements'}</h1>
      {progress && (
        <p className="m-0 mt-1 text-[13px] text-muted">
          {progress.degree.facultyName} · AY{plan.matricYear}/{String(plan.matricYear + 1).slice(2)} intake
        </p>
      )}
      {progress && (
        <div className="mt-2">
          <CheckBadge
            status={degreeCheck(progress.degree)}
            label={`AY${plan.matricYear}/${String(plan.matricYear + 1).slice(2)} intake`}
            href={progress.degree.sources.find((s) => /nus\.edu\.sg/.test(s[1]))?.[1] ?? progress.degree.sources[0]?.[1]}
          />
        </div>
      )}
    </header>
  );

  if (curriculum.status === 'loading')
    return (
      <div className="flex flex-col gap-5">
        {header}
        <p className="m-0 text-muted">Loading degree data...</p>
      </div>
    );
  if (curriculum.status === 'error')
    return (
      <div className="flex flex-col gap-5">
        {header}
        <p className="m-0 text-bad">Could not load degree data: {curriculum.message}</p>
      </div>
    );
  if (!progress)
    return (
      <div className="flex flex-col gap-5">
        {header}
        <Card>
          <p className="m-0">This plan has no degree set.</p>
          <p className="mb-0 mt-1 text-[13px] text-muted">Create a new plan from the plan menu to pick one.</p>
        </Card>
      </div>
    );

  const { total } = progress;
  const target = total.target ?? plan.combination?.totalUnits ?? null;
  const breakdown = unitBreakdown(plan, semesters, target, new Set(progress.unneeded));
  const missing = progress.compulsory.filter((g) => g.status === 'missing').length;
  const findFor = (u: UnitLine) => {
    const cats = progress.degree.requirements.find((q) => q.id === u.id)?.categories ?? [];
    const filters = requirementFilters(cats, progress.degree.categories, ctx);
    const need = Math.min(4, Math.max(1, u.target - u.done - u.planned));
    // Fill the earliest empty space for this category, so the course replaces it instead of counting twice.
    const order = (id: string | null) => semesters.findIndex((x) => x.id === id);
    const empty = plan.slots
      .filter((x) => x.sem !== null && cats.includes(x.category) && order(x.sem) >= order(plan.currentSem) && !progress.unneeded.includes(x.id))
      .sort((a, b) => order(a.sem) - order(b.sem))[0];
    setPicking({ slot: empty ?? pickFor(u.name, [], 'Primary degree', filters[0]?.category ?? 'UE', need), filters });
  };
  const order = (id: string | null) => semesters.findIndex((x) => x.id === id);
  const catsOf = (u: UnitLine) => progress.degree.requirements.find((q) => q.id === u.id)?.categories ?? [];
  const openReq = (u: UnitLine): OpenRequirement => {
    const cats = catsOf(u);
    const filters = requirementFilters(cats, progress.degree.categories, ctx);
    return {
      key: u.id,
      name: u.name.replace(/^GE · /, ''),
      spaces: plan.slots
        .filter((x) => cats.includes(x.category) && (x.sem === null || order(x.sem) >= order(plan.currentSem)) && !progress.unneeded.includes(x.id))
        .sort((a, b) => order(a.sem) - order(b.sem)),
      filters,
      category: filters[0]?.category ?? cats[0] ?? 'UE',
      showAll: () => findFor(u),
      pickFor: (slot) => setPicking({ slot }),
    };
  };
  const electives = swappableElectives(plan, semesters, progress);
  const optionCtx = { plan, data: curriculum.data, list, year, fallbackSem: nextOpenSem(plan, semesters) };
  const left = (u: UnitLine) => u.target - u.done - u.planned;
  // The six General Education pillars, where the degree lists them on their own.
  const pillars = progress.units.filter((u) => catsOf(u).length > 0 && catsOf(u).every((c) => c.startsWith('GE-')));
  const pillarState = (u: UnitLine): ItemStatus => (u.done >= u.target ? 'done' : u.done + u.planned >= u.target ? 'planned' : 'missing');
  const pillarCourses = (u: UnitLine) => plan.modules.filter((m) => catsOf(u).includes(m.category) && !isRejected(m));
  const firstOpenPillar = pillars.find((u) => pillarState(u) === 'missing')?.id;
  // Units each requirement still needs courses for. Empty spaces don't count: they are still to choose.
  const toChoose = [
    ...progress.units.filter((u) => !pillars.includes(u)).map((u) => ({ key: u.id, name: u.name, left: left(u), find: () => findFor(u), req: openReq(u) })),
    ...progress.parts.map((p) => ({
      key: p.key,
      name: `${p.kind} in ${p.name}`,
      left: (p.units ?? 0) - p.doneUnits - p.plannedUnits,
      find: () => document.getElementById(`${p.key}-title`)?.scrollIntoView({ behavior: 'smooth' }),
      req: null,
    })),
  ].filter((x) => x.left > 0);
  // Where "short of your degree" lands: the first card with something to choose, else the unit total.
  const chooseAt = firstOpenPillar ? 'pillars' : toChoose.length > 0 ? 'choose' : 'total';
  const landing = (card: typeof chooseAt) => (card === chooseAt ? { id: 'to-choose', tabIndex: -1 } : {});

  return (
    <div className="flex flex-col gap-5">
      {header}

      <Card {...landing('total')} aria-labelledby="total-title" className="scroll-mt-20 flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <CardTitle id="total-title">Total units</CardTitle>
          <span className="text-[13px] text-muted">{target ? `${target}u total` : 'No fixed unit total'}</span>
        </div>
        <UnitBreakdownView b={breakdown} />
      </Card>

      <MajorBaskets
        degree={progress.degree}
        plan={plan}
        semesters={semesters}
        choose={(filter, codes) =>
          setPicking({
            slot: pickFor(filter.label, codes, 'Primary degree', filter.category),
            filters: codes.length ? undefined : [filter],
          })
        }
      />

      {progress.utcp.length > 0 && (
        <Card className="flex flex-col gap-3" aria-label="UTCP programme progress">
          <CardTitle>{progress.utcp[0]!.name}</CardTitle>
          <p className="m-0 text-sm text-muted">{progress.utcp[0]!.detail}</p>
          <Badge>{progress.utcp[0]!.status === 'done' ? 'Completed' : progress.utcp[0]!.status === 'planned' ? 'Fully planned' : 'Requirements remaining'}</Badge>
          {progress.utcp.slice(1).map((row) => (
            <p key={row.name} className="m-0 text-sm">
              {row.name}
            </p>
          ))}
          <Link to="/settings" className="text-sm text-accent underline">
            Update college or engagement in Settings
          </Link>
        </Card>
      )}

      {pillars.length > 0 && (
        <Card {...landing('pillars')} aria-labelledby="pillars-title" className="scroll-mt-20 flex flex-col gap-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <CardTitle id="pillars-title">General Education pillars</CardTitle>
            <span className="text-[13px] text-muted">
              {pillars.filter((u) => pillarState(u) === 'done').length} of {pillars.length} cleared · {pillars.filter((u) => pillarState(u) === 'planned').length} planned
            </span>
          </div>
          <div className="mb-1 flex h-1.5 overflow-hidden rounded-full bg-canvas" aria-hidden>
            <div className="bg-good" style={{ width: `${(pillars.filter((u) => pillarState(u) === 'done').length / pillars.length) * 100}%` }} />
            <div className="bg-ink/45" style={{ width: `${(pillars.filter((u) => pillarState(u) === 'planned').length / pillars.length) * 100}%` }} />
          </div>
          <p className="m-0 mb-1 flex flex-col text-[13px] text-muted">
            <span>Every student clears one course in each.</span>
            <span>Tap an open one to see what counts.</span>
          </p>
          {pillars.map((u) => {
            const state = pillarState(u);
            if (state === 'missing') return <OpenRequirementRow key={u.id} req={openReq(u)} ctx={optionCtx} aside="Open" defaultOpen={u.id === firstOpenPillar} />;
            const courses = pillarCourses(u);
            const prefix = state === 'done' ? 'Cleared by ' : 'Planned: ';
            const inner = (
              <>
                <StatusIcon status={state} />
                <span className="min-w-0 flex-1 font-medium">{u.name.replace(/^GE · /, '')}</span>
                <span className={cn('text-muted', courses.length > 1 ? 'min-w-0 max-w-[55%] text-right' : 'shrink-0')}>
                  {courses.length === 0
                    ? state === 'done'
                      ? 'Cleared'
                      : 'Planned'
                    : courses.length === 1
                      ? `${prefix}${courses[0]!.code}`
                      : [prefix, ...courses.flatMap((m, i) => [i > 0 ? ', ' : '', <CourseLink key={m.id} code={m.code} />])]}
                </span>
              </>
            );
            // One course: the whole row opens it in the plan. Several: each code does.
            return courses.length === 1 ? (
              <Link key={u.id} to="/plan" search={{ show: courses[0]!.id }} className="flex min-h-11 items-center gap-2 rounded-[10px] px-2 text-[13px] hover:bg-canvas">
                {inner}
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </Link>
            ) : (
              <div key={u.id} className="flex min-h-11 items-center gap-2 px-2 text-[13px]">
                {inner}
              </div>
            );
          })}
        </Card>
      )}

      <Card {...landing('choose')} aria-labelledby="choose-title" className="scroll-mt-20 flex flex-col gap-1">
        <CardTitle id="choose-title" className="mb-1">
          Still to choose
        </CardTitle>
        {toChoose.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Every requirement has its courses.</p>
        ) : (
          <>
            <p className="m-0 mb-1 flex flex-col text-[13px] text-muted">
              <span>Units with no course picked yet.</span>
              <span>Tap one to see what counts.</span>
            </p>
            {toChoose.map((x) => {
              const aside = `${x.left}u · ${Math.ceil(x.left / 4)} course${Math.ceil(x.left / 4) === 1 ? '' : 's'}`;
              return x.req ? (
                <OpenRequirementRow key={x.key} req={x.req} ctx={optionCtx} aside={aside} />
              ) : (
                <button key={x.key} type="button" onClick={x.find} className="flex min-h-11 items-center gap-2 rounded-[10px] px-2 text-left text-[13px] hover:bg-canvas">
                  <span className="min-w-0 flex-1 font-medium">{x.name}</span>
                  <span className="shrink-0 text-muted">{aside}</span>
                </button>
              );
            })}
          </>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card aria-labelledby="units-title" className="flex flex-col gap-1">
          <CardTitle id="units-title" className="mb-2">
            By category
          </CardTitle>
          {progress.units.map((u) => (
            <UnitRow key={u.id} u={u} onFind={() => findFor(u)} />
          ))}
        </Card>

        <Card id="core" tabIndex={-1} aria-labelledby="core-title" className="scroll-mt-20 flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <CardTitle id="core-title">Compulsory courses</CardTitle>
            {missing > 0 ? <Badge tone="bad">{missing} not in plan</Badge> : <Badge tone="good">All in plan</Badge>}
          </div>
          {progress.compulsory.length === 0 ? (
            <p className="m-0 text-[13px] text-muted">No verified course list for this programme yet.</p>
          ) : (
            <GroupList groups={progress.compulsory} onAdd={(g) => setPick(pickFor(g.name, g.codes, 'Primary degree', 'CORE'))} />
          )}
        </Card>
      </div>

      {progress.parts.map((p) => (
        <ProgrammeCard
          key={p.key}
          p={p}
          onRemove={
            /^(minor|major|specialisation)-/.test(p.key) ? () => setRemoving({ kind: p.key.split('-')[0] as AdditionalKind, id: p.key.slice(p.key.indexOf('-') + 1) }) : undefined
          }
          onAdd={(label, codes) => setPick(pickFor(label, codes, `${p.kind}: ${p.name}`))}
          swap={
            electives.length > 0 &&
            stillNeeded(p).codes.length > 0 && (
              <SwapElectives
                electives={electives}
                semesters={semesters}
                onSwap={(m) => {
                  const { label, codes } = stillNeeded(p);
                  setPicking({ slot: pickFor(label, codes, `${p.kind}: ${p.name}`), replacing: m });
                }}
              />
            )
          }
        />
      ))}

      <Link to="/settings" hash="programmes" className="flex min-h-11 items-center gap-2 rounded-[10px] bg-ink/5 px-4 text-[13px] font-medium text-accent hover:bg-accent-soft">
        <Plus className="size-4 shrink-0" aria-hidden /> Add a minor, second major or specialisation
      </Link>

      {progress.manual.length > 0 && (
        <Card aria-labelledby="manual-title" className="p-0">
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-5 [&::-webkit-details-marker]:hidden">
              <CardTitle id="manual-title">Check yourself ({progress.manual.length})</CardTitle>
              <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="m-0 flex list-none flex-col gap-3 px-5 pb-5">
              {progress.manual.map((m) => (
                <li key={m.name} className="text-[13px]">
                  <b>{m.name}</b>
                  <p className="m-0 text-muted">
                    {m.detail}{' '}
                    {m.source && (
                      <a href={m.source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-accent">
                        Source <ExternalLink className="size-3" aria-hidden />
                      </a>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </details>
        </Card>
      )}

      <p className="m-0 text-xs text-muted">Unofficial: confirm on EduRec before you register.</p>

      {removing && curriculum.status === 'ready' && <RemoveProgrammeDialog data={curriculum.data} plan={plan} {...removing} onClose={() => setRemoving(null)} />}
      <CoursePicker
        plan={plan}
        semesters={semesters}
        facts={facts}
        open={picking !== null}
        onOpenChange={(o) => !o && setPicking(null)}
        slot={picking?.slot ?? null}
        filters={picking?.filters}
        replacing={picking?.replacing}
        initialSem={picking?.replacing?.sem ?? nextOpenSem(plan, semesters)}
      />
    </div>
  );
}

export function UnitRow({ u, onFind }: { u: UnitLine; onFind: () => void }) {
  const chosen = u.done + u.planned;
  const short = Math.max(0, u.target - chosen - u.toPick);
  // Empty "Pick" spaces hold room in a semester but aren't courses yet, so they don't count as planned.
  const toPick = Math.max(0, Math.min(u.toPick, u.target - chosen));
  const [tone, label] =
    u.issues.length && (u.done >= u.target || short + toPick === 0)
      ? (['warn', 'Check rules'] as const)
      : u.done >= u.target
        ? (['good', 'Met'] as const)
        : short > 0
          ? (['bad', `${short}u short`] as const)
          : toPick > 0
            ? (['warn', `${toPick}u to pick`] as const)
            : (['accent', 'Planned'] as const);
  const open = short + toPick;
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="min-w-0 text-left font-medium">{u.name}</span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-muted">
            {Math.min(chosen, 999)}/{u.target}u
          </span>
          <Badge tone={tone}>{label}</Badge>
        </span>
      </div>
      <BreakdownBar target={u.target} values={{ done: u.done, planned: u.planned, toPick: u.toPick }} />
      {u.issues.map((t) => (
        <span key={t} className="text-left text-xs text-warn">
          {t}
        </span>
      ))}
    </>
  );
  if (open === 0) return <div className="flex flex-col gap-1.5 border-b border-line py-2.5 last:border-0">{body}</div>;
  return (
    <button
      type="button"
      onClick={onFind}
      aria-label={`${u.name}: ${label}. Find a course`}
      className="flex min-h-11 w-full flex-col gap-1.5 border-b border-line py-2.5 text-left last:border-0 hover:bg-canvas"
    >
      {body}
      <span className="flex items-center gap-1 text-[13px] font-medium text-accent">
        <Plus className="size-4" aria-hidden /> Find a course
      </span>
    </button>
  );
}

export function GroupList({ groups, onAdd }: { groups: GroupLine[]; onAdd: (g: GroupLine) => void }) {
  const open = groups.filter((g) => g.status !== 'done');
  const done = groups.filter((g) => g.status === 'done');
  const row = (g: GroupLine) => <GroupRow key={g.id} g={g} onAdd={onAdd} />;
  return (
    <>
      <ul className="m-0 list-none p-0">{open.map(row)}</ul>
      {done.length > 0 && (
        <details className="group">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium text-muted [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
            {done.length} done
          </summary>
          <ul className="m-0 list-none p-0">{done.map(row)}</ul>
        </details>
      )}
    </>
  );
}

/** One compulsory course or choice. Tapping a course that is in the plan opens it there. */
function GroupRow({ g, onAdd }: { g: GroupLine; onAdd: (g: GroupLine) => void }) {
  const first = useCourseInPlan(g.matched[0]);
  // "Choose 2 of" rows link each picked code instead.
  const single = g.choose <= 1 ? first : undefined;
  const body = (
    <>
      {g.status === 'missing' && g.matched.length > 0 ? (
        <span className="text-accent" title="Partly planned">
          <Circle className="size-[18px]" aria-hidden />
          <span className="sr-only">Partly planned</span>
        </span>
      ) : (
        <StatusIcon status={g.status} />
      )}
      <span className="min-w-0 flex-1">
        <b>{g.matched[0] ?? (g.codes.length === 1 ? g.codes[0] : g.name)}</b>{' '}
        <span className="text-muted">
          {g.codes.length > 1 ? (g.choose > 1 ? `choose ${g.choose} of ${g.codes.length}` : `one of ${g.codes.slice(0, 4).join(', ')}${g.codes.length > 4 ? '...' : ''}`) : g.name}
        </span>
        {g.choose > 1 && (
          <span className="block text-xs text-muted">
            {g.matched.length} of {g.choose} picked
            {g.matched.length > 0 && ': '}
            {g.matched.flatMap((c, i) => [i > 0 ? ', ' : '', <CourseLink key={c} code={c} />])}
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className="flex min-h-11 items-center gap-2.5 border-b border-line py-1.5 text-[13px] last:border-0">
      {single ? (
        <Link to="/plan" search={{ show: single.id }} className="-mx-1 flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-1 hover:bg-canvas">
          {body}
          <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
        </Link>
      ) : (
        body
      )}
      {g.status === 'missing' && (
        <button type="button" onClick={() => onAdd(g)} className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 font-medium text-accent hover:bg-accent-soft">
          <Plus className="size-4" aria-hidden /> Add
        </button>
      )}
    </li>
  );
}

function BasketRow({ b, onAdd }: { b: BasketLine; onAdd: () => void }) {
  const need = b.choose ?? 1;
  return (
    <li className="flex flex-col gap-2 border-b border-line py-3 last:border-0">
      <div className="flex items-center gap-2.5 text-[13px]">
        <StatusIcon status={b.status} />
        <span className="min-w-0 flex-1">
          <b>{b.name}</b>{' '}
          <span className="text-muted">
            {Math.min(b.matched.length, need)} of {need} picked
          </span>
        </span>
        {b.status === 'missing' && (
          <button type="button" onClick={onAdd} className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 font-medium text-accent hover:bg-accent-soft">
            <Plus className="size-4" aria-hidden /> Pick
          </button>
        )}
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0 pl-7">
        {b.codes.map((c) => (
          <li key={c} className={cn('rounded-full px-2 py-0.5 text-xs', b.matched.includes(c) ? 'bg-accent-soft font-semibold text-accent' : 'bg-canvas text-muted')}>
            {b.matched.includes(c) ? <CourseLink code={c} className="no-underline" /> : c}
          </li>
        ))}
      </ul>
    </li>
  );
}

/** Courses counted in both this programme and the degree. The cap differs by programme, so the student checks the NUS page linked above. */
function SharedCourses({ codes }: { codes: string[] }) {
  const more = codes.length > 4 ? `, +${codes.length - 4} more` : '';
  return (
    <p className="m-0 flex flex-col text-[13px] text-muted">
      <span>
        {codes.length} {codes.length === 1 ? 'course also counts' : 'courses also count'} towards your degree: {codes.slice(0, 4).join(', ')}
        {more}.
      </span>
      <span>Check how many your programme lets you share.</span>
    </p>
  );
}

export function ProgrammeCard({
  p,
  onAdd,
  onRemove,
  swap,
}: {
  p: ProgrammeProgress;
  onRemove?: () => void;
  onAdd: (label: string, codes: string[]) => void;
  /** Shown while the programme is short. */ swap?: ReactNode;
}) {
  const target = p.units ?? 20;
  const covered = p.doneUnits + p.plannedUnits;
  return (
    <Card aria-labelledby={`${p.key}-title`} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <CardTitle id={`${p.key}-title`}>
          <span className="text-muted">{p.kind}:</span> {p.name}
        </CardTitle>
        <span className="text-[13px] text-muted">
          {covered}/{target}u
        </span>
      </div>
      {onRemove && (
        <Button className="self-end" variant="ghost" onClick={onRemove} aria-label={`Remove ${p.name}`}>
          Remove
        </Button>
      )}
      <CheckBadge status={p.check} label="your intake" href={p.sources[0]?.[1]} />
      <BreakdownBar target={target} values={{ done: p.doneUnits, planned: p.plannedUnits }} />
      {p.shared && <SharedCourses codes={p.shared} />}
      {p.groups.length > 0 && <GroupList groups={p.groups} onAdd={(g) => onAdd(g.name, g.codes)} />}
      {p.baskets.length > 0 && (
        <ul className="m-0 list-none p-0">
          {p.baskets.map((b) => (
            <BasketRow key={b.name} b={b} onAdd={() => onAdd(`${p.name}: ${b.name}`, b.codes)} />
          ))}
        </ul>
      )}
      {p.groups.length === 0 && p.baskets.length === 0 && <p className="m-0 text-[13px] text-muted">No course list on file yet.</p>}
      {/* Lists can be met while units are still short: always offer a way to add the rest. */}
      {covered < target && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-ink/5 px-3 py-1.5 text-[13px] text-muted">
          <span>{target - covered}u to go</span>
          <button
            type="button"
            onClick={() => onAdd(p.name, [...new Set([...p.groups, ...p.baskets].flatMap((x) => x.codes))])}
            className="flex min-h-9 items-center gap-1 rounded-lg px-2 font-medium text-accent hover:bg-accent-soft"
          >
            <Plus className="size-4" aria-hidden /> Add a course
          </button>
        </div>
      )}
      {covered < target && swap}
    </Card>
  );
}
