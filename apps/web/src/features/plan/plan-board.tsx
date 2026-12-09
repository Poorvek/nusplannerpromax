import { checkPlan, semesterUnits, type PlanModule, type Slot } from '@plannermax/domain';
import { AlertCircle, CalendarDays, ChevronDown, LayoutGrid, List, Plus, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useCourseFacts } from '@/lib/course-facts';
import { db } from '@/lib/db';
import { useMeta } from '@/lib/hooks';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { BoardDnd, Draggable, DropSemester, justDragged } from './board-dnd';
import { CoursePicker } from './course-picker';
import { ModuleSheet } from './module-sheet';
import { ModuleRow, SlotRow } from './plan-items';
import { PlanList } from './plan-list';
import { TimetableView } from '@/features/timetable/timetable-view';

/** Soft load band from the spreadsheet: under 18 or over 23 units in a regular semester gets a flag. */
const LOAD_MIN = 18;
const LOAD_MAX = 23;

export type PlanView = 'blocks' | 'list' | 'timetable';

export function PlanBoard() {
  const { plan, semesters } = usePlan();
  const facts = useCourseFacts(plan, semesters);
  const stored = useMeta('planView');
  const view: PlanView = stored === 'list' || stored === 'timetable' ? stored : 'blocks';
  const [picker, setPicker] = useState<{ sem?: string; slot?: Slot } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  const issues = useMemo(() => checkPlan(plan, semesters, facts), [plan, semesters, facts]);
  const errorCount = [...issues.values()].flat().filter((i) => i.severity === 'error').length;
  const open = plan.modules.find((m) => m.id === openId) ?? null;
  const unplacedUnits = plan.slots.filter((s) => s.sem === null).reduce((n, s) => n + s.units, 0);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const semLabel = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;

  async function undo() {
    const reason = await plans.undo(plan.id);
    setMessage(reason ? `Undid: ${reason}.` : 'Nothing to undo.');
  }

  const unitsIn = (sem: string) => semesterUnits(plan, sem) + plan.slots.filter((s) => s.sem === sem).reduce((n, s) => n + s.units, 0);
  const years = [...new Set(semesters.map((s) => s.year))];
  const specialUsed = (sems: typeof semesters) => sems.some((s) => s.type === 3 && (plan.modules.some((m) => m.sem === s.id) || plan.slots.some((x) => x.sem === s.id)));
  const unitsFor = (m: PlanModule, sem: string) => (m.split ? (m.split[sem] ?? 0) : m.units);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Plan</p>
          <h1 className="m-0 text-2xl font-semibold tracking-tight md:text-[28px]">Semester board</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="Show modules as" className="flex rounded-[9px] border border-line-strong bg-surface p-0.5">
            {(
              [
                ['blocks', 'Blocks', LayoutGrid],
                ['list', 'List', List],
                ['timetable', 'Timetable', CalendarDays],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => void db.meta.put({ key: 'planView', value })}
                className={cn(
                  'flex min-h-10 items-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium md:min-h-8',
                  view === value ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                )}
              >
                <Icon className="size-4" aria-hidden /> {label}
              </button>
            ))}
          </div>
          <Button onClick={() => void undo()}>
            <Undo2 aria-hidden /> Undo
          </Button>
          <Button variant="primary" onClick={() => setPicker({ sem: plan.currentSem })}>
            <Plus aria-hidden /> Add module
          </Button>
        </div>
      </header>

      {errorCount > 0 && (
        <div role="status" className="flex items-start gap-2 rounded-xl bg-bad-soft px-4 py-3 text-[13px] text-bad">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <b>
              {errorCount} problem{errorCount > 1 ? 's' : ''} to look at.
            </b>{' '}
            Tap a red module to see why.
          </span>
        </div>
      )}
      <p role="status" aria-live="polite" className="m-0 min-h-5 text-[13px] text-muted empty:hidden">
        {message}
      </p>

      {unplacedUnits > 0 && view !== 'timetable' && <p className="m-0 text-[13px] text-muted">{unplacedUnits} units not placed yet. Add modules to any semester.</p>}

      {view === 'timetable' ? (
        <TimetableView plan={plan} semesters={semesters} />
      ) : view === 'list' ? (
        <PlanList plan={plan} semesters={semesters} issues={issues} onOpen={setOpenId} onPick={(slot) => setPicker({ slot })} />
      ) : (
        <BoardDnd plan={plan} semLabel={semLabel} onMessage={setMessage}>
          {years.map((year) => {
            const yearSems = semesters.filter((s) => s.year === year);
            const done = yearSems.every((s) => s.index < currentIndex);
            const open = !done || expanded.has(year);
            const yearUnits = yearSems.reduce((n, s) => n + unitsIn(s.id), 0);
            return (
              <Card key={year} className="p-3 sm:p-4" aria-labelledby={`year-${year}`}>
                <div className={cn('flex items-center justify-between gap-2', open && 'mb-3')}>
                  <h2 id={`year-${year}`} className="m-0 text-xs font-semibold uppercase tracking-wider text-muted">
                    Year {year} · {yearSems[0]?.academicLabel.split(' ')[0]}
                    {done && ` · ${yearUnits} units done`}
                  </h2>
                  {done && (
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() =>
                        setExpanded((e) => {
                          const n = new Set(e);
                          if (n.has(year)) n.delete(year);
                          else n.add(year);
                          return n;
                        })
                      }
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
                      const slots = plan.slots.filter((x) => x.sem === s.id);
                      const units = unitsIn(s.id);
                      const isCurrent = s.id === plan.currentSem;
                      const isPast = s.index < currentIndex;
                      const exchange = plan.exchangeSems.includes(s.id);
                      const internship = plan.internships.find((i) => i.sem === s.id);
                      const regular = s.type !== 3 && !exchange && !internship;
                      const loadFlag = regular && !isPast && units > 0 && (units < LOAD_MIN || units > LOAD_MAX);
                      if (s.type === 3 && !mods.length && !slots.length) {
                        return (
                          <DropSemester key={s.id} id={s.id} label={s.label} className="col-span-full flex rounded-xl border border-dashed border-line">
                            <button
                              type="button"
                              onClick={() => setPicker({ sem: s.id })}
                              className="min-h-10 w-full px-3 py-1.5 text-left text-[13px] text-muted hover:text-accent"
                            >
                              + Special term (May to Jul)
                            </button>
                          </DropSemester>
                        );
                      }
                      return (
                        <DropSemester
                          key={s.id}
                          id={s.id}
                          label={s.label}
                          className={cn('flex flex-col gap-1.5 rounded-xl border p-2.5', isCurrent ? 'border-accent bg-accent-soft/50' : 'border-line bg-[#fafaf7]')}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <b>
                              {s.type === 3 ? 'Special term' : `Sem ${s.type}`}
                              {isCurrent && ' · Now'}
                              {exchange && ` · Exchange${plan.exchangeHosts[s.id] ? `, ${plan.exchangeHosts[s.id]}` : ''}`}
                              {internship && ` · ${internship.name}`}
                            </b>
                            <span className={cn('text-[13px]', loadFlag ? 'font-semibold text-warn' : 'text-muted')}>
                              {units}u{loadFlag && (units < LOAD_MIN ? ' · light' : ' · heavy')}
                            </span>
                          </div>
                          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                            {mods.map((m) => (
                              <li key={m.id}>
                                <Draggable id={`module:${m.id}`} disabled={!!m.split}>
                                  <ModuleRow m={m} units={unitsFor(m, s.id)} issues={issues.get(m.id)} onOpen={() => !justDragged() && setOpenId(m.id)} />
                                </Draggable>
                              </li>
                            ))}
                            {slots.map((x) => (
                              <li key={x.id}>
                                <Draggable id={`slot:${x.id}`}>
                                  <SlotRow slot={x} onPick={() => !justDragged() && setPicker({ slot: x })} />
                                </Draggable>
                              </li>
                            ))}
                          </ul>
                          {
                            <button
                              type="button"
                              onClick={() => setPicker({ sem: s.id })}
                              className="min-h-11 rounded-[10px] px-2 py-2 text-[12.5px] text-muted hover:text-accent md:min-h-0"
                              aria-label={`Add a module to ${s.label}`}
                            >
                              + Add a module
                            </button>
                          }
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
      <CoursePicker
        plan={plan}
        semesters={semesters}
        facts={facts}
        open={picker !== null}
        onOpenChange={(o) => !o && setPicker(null)}
        initialSem={picker?.sem}
        slot={picker?.slot ?? null}
      />
      <ModuleSheet plan={plan} semesters={semesters} module={open} issues={open ? (issues.get(open.id) ?? []) : []} onClose={() => setOpenId(null)} onMessage={setMessage} />
    </div>
  );
}
