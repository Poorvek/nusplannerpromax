import { BEFORE_NUS, checkPlan, isDeclaredSpace, semesterLoad, semesterUnits, studyYear, suAllowed, underloadAllowed, type PlanModule, type Slot } from '@plannerpromax/domain';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ChevronDown, LayoutGrid, List, Plus, Sun, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from '@/components/toaster';
import { allocationCategories, loadBand, resolveDegree } from '@plannerpromax/curriculum';
import { useCurriculum } from '@/lib/curriculum';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CourseRegPanel } from '@/features/coursereg/coursereg-panel';
import { ExchangeSheet } from '@/features/exchange/exchange-sheet';
import { useCourseFacts } from '@/lib/course-facts';
import { db } from '@/lib/db';
import { useMeta } from '@/lib/hooks';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { BoardDnd, Draggable, DropSemester, justDragged } from './board-dnd';
import { CoursePicker } from './course-picker';
import { ModuleSheet } from './module-sheet';
import { countsTag, groupSpaces, ModuleRow, SlotRow, SpaceGroup, SpaceMenu, suggestionSpace } from './plan-items';
import { useUnneededSlots } from '@/lib/unneeded';

import { PlanList } from './plan-list';
import { UnplacedTray } from './unplaced-tray';

/** Soft load band from the spreadsheet: under 18 or over 23 units in a regular semester gets a flag. */
const LOAD_MIN = 18;
const LOAD_MAX = 23;

export type PlanView = 'blocks' | 'list';

export function PlanBoard() {
  const { plan, semesters } = usePlan();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = plan.modules.find((m) => m.id === openId) ?? null;
  const facts = useCourseFacts(plan, semesters, open?.code);
  const curriculum = useCurriculum();
  const categoryNames = useMemo(() => allocationCategories(curriculum.status === 'ready' ? curriculum.data : null, plan), [curriculum, plan]);
  // Part-time degrees plan fewer units every semester, so theirs are never "light".
  const partTime = useMemo(
    () => curriculum.status === 'ready' && !!plan.degreeId && loadBand(resolveDegree(curriculum.data, plan.degreeId, plan.matricYear, plan.combination)).target < 20,
    [curriculum, plan.degreeId, plan.matricYear, plan.combination],
  );
  const stored = useMeta('planView');
  const view: PlanView = stored === 'list' ? 'list' : 'blocks';
  const [picker, setPicker] = useState<{ sem?: string; slot?: Slot; replacing?: PlanModule } | null>(null);
  const [exchangeSem, setExchangeSem] = useState<string | null>(null);
  // Plan changes are told in the toast at the bottom, with Undo, so they show however far down the page you are.
  const setMessage = (text: string) => toast(text, { undo: !/^(Undid|Nothing to undo)/.test(text) });
  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  const issues = useMemo(() => checkPlan(plan, semesters, facts), [plan, semesters, facts]);
  /** Years opened or folded by hand. The rest start open, except finished ones. */
  const [folds, setFolds] = useState<Record<number, boolean>>({});
  const openYears = (ys: number[]) => setFolds((f) => ({ ...f, ...Object.fromEntries(ys.map((y) => [y, true])) }));
  const semLabel = (id: string) => (id === BEFORE_NUS ? 'Before NUS' : (semesters.find((s) => s.id === id)?.label ?? id));
  // Exemptions such as polytechnic advanced placement credits sit before the first semester.
  const beforeNus = plan.modules.filter((m) => m.sem === BEFORE_NUS);
  const [flash, setFlash] = useState<string | null>(null);
  const [scrollTo, setScrollTo] = useState<{ sem?: string; tray?: boolean } | null>(null);
  const search = useSearch({ strict: false }) as { open?: string; sem?: string; tray?: number; show?: string };
  // A course pointed at from elsewhere ("already in your plan"): its year opens, it scrolls into view and glows briefly.
  const [glow, setGlow] = useState<string | null>(null);
  function showCourse(id: string) {
    const m = plan.modules.find((x) => x.id === id);
    if (!m) return;
    const year = semesters.find((s) => s.id === m.sem)?.year;
    if (year) openYears([year]);
    setGlow(id);
    setTimeout(() => setGlow((g) => (g === id ? null : g)), 2600);
    requestAnimationFrame(() => setTimeout(() => document.querySelector(`[data-module="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120));
  }
  const navigate = useNavigate();

  // Deep links (/plan?open=, ?sem=, ?tray=) from Home: act once, then clear the params so back and refresh behave.
  useEffect(() => {
    if (search.show) showCourse(search.show);
    if (!search.open && !search.sem && !search.tray) {
      if (search.show) void navigate({ to: '/plan', search: {}, replace: true });
      return;
    }
    const yearOf = (id: string) => semesters.find((s) => s.id === id)?.year;
    const years: number[] = [];
    const m = search.open ? plan.modules.find((x) => x.id === search.open) : undefined;
    if (m) {
      setOpenId(m.id);
      years.push(yearOf(m.sem) ?? 0);
    }
    if (search.sem && yearOf(search.sem)) {
      years.push(yearOf(search.sem)!);
      setScrollTo({ sem: search.sem });
      setFlash(search.sem);
    } else if (search.tray) setScrollTo({ tray: true });
    if (years.length) openYears(years);
    void navigate({ to: '/plan', search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.open, search.sem, search.tray, search.show, plan.modules, semesters, navigate]);

  useEffect(() => {
    if (!scrollTo) return;
    const el = scrollTo.sem
      ? document.querySelector(`section[aria-label="${semLabel(scrollTo.sem)}"], [role="row"][data-sem="${scrollTo.sem}"]`)
      : document.getElementById('unplaced-title');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setScrollTo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollTo]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2500);
    return () => clearTimeout(t);
  }, [flash]);

  const pickSlot = (id: string) => {
    const slot = plan.slots.find((x) => x.id === id);
    if (slot) setPicker({ slot });
  };

  async function undo() {
    const reason = await plans.undo(plan.id);
    setMessage(reason ? `Undid: ${reason}.` : 'Nothing to undo.');
  }

  async function confirmGuesses(mods: PlanModule[]) {
    const ids = new Set(mods.map((m) => m.id));
    await plans.update(plan.id, `Confirmed ${mods.length} guessed ${mods.length === 1 ? 'course' : 'courses'}`, (d) => {
      for (const x of d.modules) if (ids.has(x.id)) delete x.assumed;
    });
    setMessage(`Confirmed ${mods.length} ${mods.length === 1 ? 'course' : 'courses'}.`);
  }

  // Spaces the plan's courses already fill don't count, and show apart as "Not needed".
  const unneeded = useUnneededSlots();
  const unitsIn = (sem: string) => semesterUnits(plan, sem) + plan.slots.filter((s) => s.sem === sem && !unneeded.has(s.id)).reduce((n, s) => n + s.units, 0);
  const years = [...new Set(semesters.map((s) => s.year))];
  const specialUsed = (sems: typeof semesters) => sems.some((s) => s.type === 3 && (plan.modules.some((m) => m.sem === s.id) || plan.slots.some((x) => x.sem === s.id)));
  // A year past the degree's usual length can be added for an extra semester or leave, and removed again while it is empty.
  const lastYear = plan.durationYears;
  const usualYears =
    curriculum.status === 'ready' && plan.degreeId ? (resolveDegree(curriculum.data, plan.degreeId, plan.matricYear, plan.combination)?.durationYears ?? 4) : 4;
  const inLast = (sem: string | null) => sem !== null && studyYear(sem) === lastYear;
  const spareYear =
    lastYear > usualYears &&
    !inLast(plan.currentSem) &&
    ![...plan.modules.flatMap((m) => [m.sem, ...Object.keys(m.split ?? {})]), ...plan.slots.map((x) => x.sem), ...plan.internships.map((i) => i.sem), ...plan.exchangeSems].some(
      inLast,
    );
  async function setYears(n: number) {
    const text = n > lastYear ? `Added Year ${n}` : `Removed Year ${lastYear}`;
    await plans.update(plan.id, text, (d) => void (d.durationYears = n));
    setMessage(`${text}.`);
  }
  const unitsFor = (m: PlanModule, sem: string) => (m.split ? (m.split[sem] ?? 0) : m.units);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div>
          <p className="m-0 mb-1 hidden text-xs font-semibold uppercase tracking-wider text-muted md:block">Plan</p>
          <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Semester board</h1>
        </div>
        <div className="flex w-full items-center gap-2 md:w-auto">
          <div role="group" aria-label="Show courses as" className="flex rounded-[9px] border border-line-strong bg-surface p-0.5">
            {(
              [
                ['blocks', 'Blocks', LayoutGrid],
                ['list', 'List', List],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                aria-label={label}
                onClick={() => void db.meta.put({ key: 'planView', value })}
                className={cn(
                  'flex min-h-10 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium sm:px-3 md:min-h-8',
                  view === value ? 'bg-accent-soft text-ink' : 'text-muted hover:text-ink',
                )}
              >
                <Icon className="size-4" aria-hidden /> <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          <Button onClick={() => void undo()} aria-label="Undo" className="ml-auto max-sm:px-2.5">
            <Undo2 aria-hidden /> <span className="hidden sm:inline">Undo</span>
          </Button>
          <Button variant="primary" onClick={() => setPicker({ sem: plan.currentSem })}>
            <Plus aria-hidden /> Add course
          </Button>
        </div>
      </header>

      <CourseRegPanel plan={plan} semesters={semesters} facts={facts} />

      {beforeNus.length > 0 && (
        <Card aria-labelledby="before-nus" className="flex flex-col gap-2">
          <h2 id="before-nus" className="m-0 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wider text-muted">
            <span>Before NUS · exemptions</span>
            <span className="normal-case">{beforeNus.reduce((n, m) => n + m.units, 0)}u</span>
          </h2>
          <ul className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2">
            {beforeNus.map((m) => (
              <li key={m.id}>
                <ModuleRow m={m} units={m.units} onOpen={() => setOpenId(m.id)} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {view === 'list' ? (
        <>
          <UnplacedTray plan={plan} semesters={semesters} onPick={pickSlot} onMessage={setMessage} />
          <PlanList plan={plan} semesters={semesters} issues={issues} onOpen={setOpenId} onPick={(slot) => setPicker({ slot })} />
        </>
      ) : (
        <BoardDnd plan={plan} semLabel={semLabel} onMessage={setMessage}>
          <UnplacedTray plan={plan} semesters={semesters} onPick={pickSlot} onMessage={setMessage} draggable />
          {years.map((year) => {
            const yearSems = semesters.filter((s) => s.year === year);
            const done = yearSems.every((s) => s.index < currentIndex);
            const guesses = plan.modules.filter((m) => m.assumed && yearSems.some((s) => s.id === m.sem));
            const open = folds[year] ?? (!done || guesses.length > 0);
            const inYear = (sem: string | null) => yearSems.some((s) => s.id === sem);
            const yearUnits =
              yearSems.reduce((n, s) => n + semesterUnits(plan, s.id), 0) + plan.slots.filter((x) => inYear(x.sem) && isDeclaredSpace(x)).reduce((n, x) => n + x.units, 0);
            return (
              <Card key={year} className="p-3 sm:p-4" aria-labelledby={`year-${year}`}>
                <div className={cn('flex items-center justify-between gap-2', open && 'mb-3')}>
                  <h2 id={`year-${year}`} className="m-0 text-xs font-semibold uppercase tracking-wider text-muted">
                    Year {year} · {yearSems[0]?.academicLabel.split(' ')[0]}
                    {(done || !open) && (
                      <span className="normal-case">
                        {' '}
                        · {yearUnits}u{done && ' done'}
                      </span>
                    )}
                  </h2>
                  {guesses.length > 0 && (
                    <button type="button" onClick={() => void confirmGuesses(guesses)} className="min-h-9 rounded-lg px-2 text-[13px] font-medium text-muted hover:text-ink">
                      {guesses.length} {guesses.length === 1 ? 'guess' : 'guesses'} · <span className="text-accent">Confirm all</span>
                    </button>
                  )}
                  {(!done || guesses.length === 0) && (
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-label={`${open ? 'Hide' : 'Show'} Year ${year}`}
                      onClick={() => setFolds((f) => ({ ...f, [year]: !open }))}
                      className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-muted hover:text-ink"
                    >
                      {open ? 'Hide' : 'Show'} <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
                    </button>
                  )}
                </div>
                {open && (
                  <div className={cn('grid gap-3 sm:grid-cols-2', specialUsed(yearSems) && 'lg:grid-cols-3')}>
                    {yearSems.map((s) => {
                      const mods = plan.modules.filter((m) => m.sem === s.id || Object.hasOwn(m.split ?? {}, s.id));
                      const slots = plan.slots.filter((x) => x.sem === s.id && !unneeded.has(x.id));
                      const stale = plan.slots.filter((x) => x.sem === s.id && unneeded.has(x.id));
                      // Empty spaces are suggestions: they show apart and don't count in the semester's units.
                      const suggested = slots.filter(suggestionSpace);
                      const fixed = slots.filter((x) => !suggestionSpace(x));
                      const suggestedUnits = suggested.reduce((n, x) => n + x.units, 0);
                      const units = unitsIn(s.id);
                      const shownUnits = units - suggestedUnits;
                      const later = semesters.find((x) => x.index > s.index && x.index >= currentIndex && x.type !== 3 && !plan.exchangeSems.includes(x.id));
                      const isCurrent = s.id === plan.currentSem;
                      const isPast = s.index < currentIndex;
                      // Grades are due for finished semesters, and for this one once results are out.
                      const gradeDue = !plan.hideGpa && (isPast || (s.index === currentIndex && plan.gradesOut));
                      const exchange = plan.exchangeSems.includes(s.id);
                      const internship = plan.internships.find((i) => i.sem === s.id);
                      const regular = s.type !== 3 && !exchange && !internship;
                      // Heavy only counts courses already picked: open slots can still move to another semester.
                      const picked = semesterLoad(plan, s.id);
                      const load = units - semesterUnits(plan, s.id) + picked;
                      const light = !partTime && load > 0 && load < LOAD_MIN && !underloadAllowed(plan, semesters, s.id);
                      const heavy = picked > LOAD_MAX;
                      const loadFlag = regular && !isPast && (light || heavy);
                      if (s.type === 3 && !mods.length && !slots.length && !exchange) {
                        return (
                          <DropSemester key={s.id} id={s.id} label={s.label} className="col-span-full flex rounded-xl border border-transparent bg-ink/5">
                            <button
                              type="button"
                              onClick={() => setPicker({ sem: s.id })}
                              className="flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-muted hover:text-accent"
                            >
                              <Sun className="size-4 shrink-0" aria-hidden />
                              <span className="flex-1">Special term · May to Jul</span>
                              <Plus className="size-4 shrink-0" aria-hidden />
                            </button>
                          </DropSemester>
                        );
                      }
                      return (
                        <DropSemester
                          key={s.id}
                          id={s.id}
                          label={s.label}
                          className={cn(
                            'flex flex-col gap-1.5 rounded-xl border p-2.5',
                            isCurrent ? 'border-accent bg-accent-soft/50' : 'border-line bg-surface-alt',
                            flash === s.id && 'ring-2 ring-accent',
                          )}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <b>
                              {s.type === 3 ? 'Special term' : `Sem ${s.type}`}
                              {isCurrent && ' · Now'}
                              {exchange && ` · Exchange${plan.exchangeHosts[s.id] ? `, ${plan.exchangeHosts[s.id]}` : ''}`}
                              {internship && ` · ${internship.name}`}
                            </b>
                            <span className={cn('text-[13px]', loadFlag ? 'font-semibold text-warn' : 'text-muted')}>
                              {shownUnits}u{loadFlag && (heavy ? ` · above the usual ${LOAD_MAX}u` : ' · light')}
                              {suggestedUnits > 0 && <span className="font-normal text-muted"> · {suggestedUnits}u open</span>}
                            </span>
                          </div>
                          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                            {mods.map((m) => (
                              <li
                                key={m.id}
                                data-module={m.id}
                                className={cn('rounded-[10px] transition-shadow duration-500', glow === m.id && 'ring-2 ring-accent ring-offset-2')}
                              >
                                <Draggable id={`module:${m.id}`} disabled={!!m.split}>
                                  <ModuleRow
                                    m={m}
                                    units={unitsFor(m, s.id)}
                                    tag={m.exchange ? undefined : countsTag(m.category, categoryNames)}
                                    issues={issues.get(m.id)}
                                    onOpen={() => !justDragged() && setOpenId(m.id)}
                                    onReplace={() => setPicker({ sem: m.sem, replacing: m })}
                                    needsGrade={gradeDue}
                                    csu={facts(m.code)?.csu}
                                    su={suAllowed(m.code, facts(m.code))}
                                  />
                                </Draggable>
                              </li>
                            ))}
                            {fixed.map((x) => (
                              <li key={x.id}>
                                <Draggable id={`slot:${x.id}`}>
                                  <SlotRow
                                    slot={x}
                                    onPick={() => !justDragged() && (x.kind === 'exchange' ? setExchangeSem(s.id) : setPicker({ slot: x }))}
                                    internship={x.kind === 'internship' ? plan.internships.find((i) => i.sem === x.sem) : undefined}
                                    gradeDue={gradeDue}
                                  />
                                </Draggable>
                              </li>
                            ))}
                            {suggested.length > 0 && <li className="mt-1 px-1 text-[13px] text-muted">{isPast ? 'Not filled in' : 'Still to choose'}</li>}
                            {groupSpaces(suggested).map((group) => {
                              const rows = group.map((x, i) => (
                                <li key={x.id}>
                                  <Draggable id={`slot:${x.id}`}>
                                    <SlotRow
                                      slot={x}
                                      nth={group.length > 1 ? i + 1 : undefined}
                                      onPick={() => !justDragged() && setPicker({ slot: x })}
                                      menu={<SpaceMenu slot={x} laterSem={later ?? null} onPick={() => setPicker({ slot: x })} />}
                                    />
                                  </Draggable>
                                </li>
                              ));
                              if (group.length === 1) return rows;
                              // Keyed by what it asks for, so it stays open while its spaces are picked, moved or removed.
                              return (
                                <li key={`${group[0]!.programme} ${group[0]!.label} ${group[0]!.category} ${group[0]!.units}`}>
                                  <SpaceGroup spaces={group} onPick={() => setPicker({ slot: group[0]! })}>
                                    {rows}
                                  </SpaceGroup>
                                </li>
                              );
                            })}
                            {stale.map((x) => (
                              <li key={x.id}>
                                <SlotRow slot={x} onPick={() => setPicker({ slot: x })} />
                              </li>
                            ))}
                          </ul>
                          {
                            <button
                              type="button"
                              onClick={() => setPicker({ sem: s.id })}
                              className="flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] px-2 py-2 text-[12.5px] text-muted hover:text-accent md:min-h-0"
                              aria-label={`Add a course to ${s.label}`}
                            >
                              <Plus className="size-3.5" aria-hidden /> Add a course
                            </button>
                          }
                          {exchange && (
                            <button
                              type="button"
                              onClick={() => setExchangeSem(s.id)}
                              className="min-h-11 rounded-[10px] px-2 py-2 text-[12.5px] font-medium text-accent md:min-h-0"
                            >
                              Map exchange courses
                            </button>
                          )}
                        </DropSemester>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
        </BoardDnd>
      )}
      <p className="m-0 flex flex-wrap items-center gap-x-1 text-[13px] text-muted">
        {spareYear ? (
          <button type="button" onClick={() => void setYears(lastYear - 1)} className="min-h-9 rounded-lg px-1 font-medium hover:text-accent">
            Remove Year {lastYear}
          </button>
        ) : (
          lastYear < 8 && (
            <>
              Taking longer, or going on leave?
              <button type="button" onClick={() => void setYears(lastYear + 1)} className="min-h-9 rounded-lg px-1 font-medium text-accent">
                Add Year {lastYear + 1}
              </button>
            </>
          )
        )}
      </p>
      <CoursePicker
        plan={plan}
        semesters={semesters}
        facts={facts}
        open={picker !== null}
        onOpenChange={(o) => !o && setPicker(null)}
        initialSem={picker?.sem}
        replacing={picker?.replacing}
        slot={picker?.slot ?? null}
        onShowInPlan={showCourse}
      />
      <ModuleSheet
        key={open?.id}
        plan={plan}
        semesters={semesters}
        module={open}
        csu={open ? facts(open.code)?.csu : undefined}
        suOk={open ? suAllowed(open.code, facts(open.code)) : true}
        issues={open ? (issues.get(open.id) ?? []) : []}
        onClose={() => setOpenId(null)}
        onMessage={setMessage}
      />
      <ExchangeSheet sem={exchangeSem} onClose={() => setExchangeSem(null)} />
    </div>
  );
}
