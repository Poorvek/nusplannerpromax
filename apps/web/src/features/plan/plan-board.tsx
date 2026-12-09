import { checkPlan, semesterUnits, type PlanModule, type Slot } from '@plannerpromax/domain';
import { CalendarDays, ChevronDown, LayoutGrid, List, Plus, Undo2 } from 'lucide-react';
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
import { checksText, IssueMark, issueCounts, ModuleRow, problemsText, SlotRow } from './plan-items';
import { PlanList } from './plan-list';
import { UnplacedTray } from './unplaced-tray';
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
  const { problems, checks } = issueCounts([...issues.values()].flat());
  const open = plan.modules.find((m) => m.id === openId) ?? null;
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const semLabel = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;

  const pickSlot = (id: string) => {
    const slot = plan.slots.find((x) => x.id === id);
    if (slot) setPicker({ slot });
  };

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
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div>
          <p className="m-0 mb-1 hidden text-xs font-semibold uppercase tracking-wider text-muted md:block">Plan</p>
          <h1 className="m-0 text-2xl font-semibold tracking-tight md:text-[28px]">Semester board</h1>
        </div>
        <div className="flex w-full items-center gap-2 md:w-auto">
          <div role="group" aria-label="Show courses as" className="flex rounded-[9px] border border-line-strong bg-surface p-0.5">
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
                aria-label={label}
                onClick={() => void db.meta.put({ key: 'planView', value })}
                className={cn(
                  'flex min-h-10 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium sm:px-3 md:min-h-8',
                  view === value ? 'bg-ink text-white' : 'text-muted hover:text-ink',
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

      {problems + checks > 0 && (
        <div role="status" className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3.5 py-2.5 text-[13px]', problems ? 'bg-bad-soft' : 'bg-warn-soft')}>
          {problems > 0 && (
            <b className="flex items-center gap-1.5 text-bad">
              <IssueMark severity="error" /> {problemsText(problems)}
            </b>
          )}
          {checks > 0 && (
            <b className="flex items-center gap-1.5 text-warn">
              <IssueMark severity="warning" /> {checksText(checks)}
            </b>
          )}
          <span className="text-muted">Tap a marked course for details.</span>
        </div>
      )}
      <p role="status" aria-live="polite" className="m-0 min-h-5 text-[13px] text-muted empty:hidden">
        {message}
      </p>

      {view === 'timetable' ? (
        <TimetableView plan={plan} semesters={semesters} />
      ) : view === 'list' ? (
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
            const open = !done || expanded.has(year);
            const yearUnits = yearSems.reduce((n, s) => n + unitsIn(s.id), 0);
            return (
              <Card key={year} className="p-3 sm:p-4" aria-labelledby={`year-${year}`}>
                <div className={cn('flex items-center justify-between gap-2', open && 'mb-3')}>
                  <h2 id={`year-${year}`} className="m-0 text-xs font-semibold uppercase tracking-wider text-muted">
                    Year {year} · {yearSems[0]?.academicLabel.split(' ')[0]}
                    {done && <span className="normal-case"> · {yearUnits}u done</span>}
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
                              aria-label={`Add a course to ${s.label}`}
                            >
                              + Add a course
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
