import type { Plan, Semester } from '@plannerpromax/domain';
import { CalendarDays, Check, ChevronDown, Download, ExternalLink, List, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { examOf, useSemesterLessons } from '@/features/timetable/use-semester-lessons';
import { academicCalendar } from '@/lib/academic-calendar';
import { saveIcs } from '@/lib/ics';
import { cn, newId } from '@/lib/utils';
import { KeyDatesCalendar } from './key-dates-calendar';
import { keyDates, keyDatesToIcs, lookOutFor, shortDate, todaySgt, type KeyDate, type KeyDateKind } from './key-dates';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const KINDS: Record<KeyDateKind, { label: string; tone: 'neutral' | 'good' | 'warn' | 'bad' | 'accent' }> = {
  classes: { label: 'Classes', tone: 'accent' },
  break: { label: 'Break', tone: 'good' },
  exams: { label: 'Exams', tone: 'bad' },
  results: { label: 'Results', tone: 'good' },
  coursereg: { label: 'CourseReg', tone: 'accent' },
  deadline: { label: 'Deadline', tone: 'warn' },
  holiday: { label: 'Holiday', tone: 'neutral' },
  plan: { label: 'Plan', tone: 'neutral' },
  mine: { label: 'Mine', tone: 'neutral' },
};

const clock = (local: string) => {
  return local.slice(11, 16);
};

/** "11 Jan", "20 to 28 Feb", or for timed items "29 Dec, 09:00 to 30 Dec, 12:00". */
function when(d: KeyDate): string {
  if (d.date.includes('T')) {
    const a = `${shortDate(d.date)}, ${clock(d.date)}`;
    if (!d.end) return a;
    return d.end.slice(0, 10) === d.date.slice(0, 10) ? `${a} to ${clock(d.end)}` : `${a} to ${shortDate(d.end)}, ${clock(d.end)}`;
  }
  if (!d.end || d.end === d.date) return shortDate(d.date);
  return `${shortDate(d.date)} to ${shortDate(d.end)}`;
}

/** Exam dates (from NUSMods, cached) for one semester's courses. */
function useExams(plan: Plan, sem: Semester) {
  const { codes, loaded } = useSemesterLessons(plan, sem);
  return codes.flatMap((code) => {
    const date = examOf(loaded[code], sem)?.date;
    return date ? [{ code, date }] : [];
  });
}

export function KeyDates({ plan, semesters, update }: { plan: Plan; semesters: Semester[]; update: (label: string, fn: (d: Plan) => void) => void }) {
  const [now] = useState(() => new Date());
  const [showPast, setShowPast] = useState(false);
  const [view, setView] = useState<'list' | 'calendar'>(() => (localStorage.getItem('keyDatesView') === 'calendar' ? 'calendar' : 'list'));
  const pickView = (v: 'list' | 'calendar') => {
    setView(v);
    localStorage.setItem('keyDatesView', v);
  };
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');

  const currentIndex = Math.max(
    0,
    semesters.findIndex((s) => s.id === plan.currentSem),
  );
  const current = semesters[currentIndex]!;
  const next = semesters[currentIndex + 1] ?? current;
  const currentExams = useExams(plan, current);
  const nextExams = useExams(plan, next);
  const examKey = JSON.stringify([currentExams, nextExams]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const exams = useMemo(() => [...currentExams, ...nextExams], [examKey]);

  // The calendar always shows past dates too, so earlier months aren't empty.
  const items = useMemo(
    () => keyDates(plan, semesters, academicCalendar, { now, exams, showPast: showPast || view === 'calendar' }),
    [plan, semesters, now, exams, showPast, view],
  );
  const lookOut = useMemo(() => lookOutFor(plan, semesters), [plan, semesters]);
  const today = todaySgt(now);
  const isPast = (d: KeyDate) => (d.end ?? d.date).slice(0, 10) < today;
  const ahead = items.filter((d) => !isPast(d));
  const label = (id?: string) => semesters.find((s) => s.id === id)?.label;

  function exportIcs() {
    const mine = ahead.filter((d) => !(d.kind === 'mine' && d.done) && d.kind !== 'holiday');
    saveIcs(keyDatesToIcs(mine, plan.name, new Date()), `${plan.name.replace(/[^\w-]+/g, '-').toLowerCase()}-key-dates`);
  }

  function addOwn(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date) return;
    const t = title.trim();
    update(`Added ${t}`, (d) => void d.tasks.push({ id: newId(), title: t, date, sem: null, done: false }));
    setTitle('');
    setDate('');
    setAdding(false);
  }

  function row(d: KeyDate) {
    const kind = KINDS[d.kind];
    const day = d.date.slice(0, 10);
    const on = day <= today && (d.end ?? d.date).slice(0, 10) >= today;
    const sub = [when(d), d.note].filter(Boolean).join(' · ');
    return (
      <li key={d.id} className={cn('flex min-h-12 items-center gap-3 rounded-[10px] border border-line bg-surface px-2.5 py-1.5 text-[13px]', isPast(d) && 'opacity-60')}>
        {d.kind === 'mine' ? (
          <button
            type="button"
            aria-pressed={d.done}
            aria-label={`Mark ${d.title} ${d.done ? 'not done' : 'done'}`}
            onClick={() => update(d.done ? 'Reopened task' : 'Completed task', (p) => void (p.tasks.find((x) => x.id === d.id)!.done = !d.done))}
            className={cn(
              'relative flex size-6 shrink-0 items-center justify-center rounded-md border after:absolute after:-inset-1.5',
              d.done ? 'border-good bg-good text-inverse' : 'border-line-strong',
            )}
          >
            {d.done && <Check className="size-3.5" aria-hidden />}
          </button>
        ) : (
          <span className="flex w-11 shrink-0 flex-col items-center rounded-lg bg-canvas py-1 leading-tight">
            <b className="text-sm">{Number(day.slice(8, 10))}</b>
            <span className="text-[11px] uppercase text-muted">{MONTHS[Number(day.slice(5, 7)) - 1]!.slice(0, 3)}</span>
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className={cn('block font-medium', d.done && 'text-muted line-through')}>{d.title}</span>
          <span className="block text-xs text-muted">{sub}</span>
        </span>
        {on && <Badge tone="accent">On now</Badge>}
        <Badge tone={kind.tone} className="hidden shrink-0 sm:inline-flex">
          {kind.label}
        </Badge>
        {d.kind === 'mine' && (
          <Button variant="ghost" size="icon" aria-label={`Delete ${d.title}`} onClick={() => update('Deleted task', (p) => void (p.tasks = p.tasks.filter((x) => x.id !== d.id)))}>
            <Trash2 aria-hidden />
          </Button>
        )}
      </li>
    );
  }

  /** Dates by month, with today's line in this month, after everything that has already started. */
  function groups(list: KeyDate[]) {
    const month = today.slice(0, 7);
    const byMonth = new Map<string, KeyDate[]>([[month, []]]);
    for (const d of list) byMonth.set(d.date.slice(0, 7), [...(byMonth.get(d.date.slice(0, 7)) ?? []), d]);
    return [...byMonth]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, ds]) => {
        const started = key === month ? ds.filter((d) => d.date.slice(0, 10) < today) : [];
        return (
          <section key={key} className="flex flex-col gap-1.5">
            <h3 className="m-0 mt-2 text-xs font-semibold uppercase tracking-wider text-muted">
              {MONTHS[Number(key.slice(5)) - 1]} {key.slice(0, 4)}
            </h3>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {started.map(row)}
              {key === month && (
                <li className="flex items-center gap-2 py-1" aria-label={`Today, ${shortDate(today)}`}>
                  <Badge tone="accent">Now</Badge>
                  <span className="text-[13px] text-muted">{shortDate(today)}</span>
                  <span aria-hidden className="h-px flex-1 bg-accent" />
                </li>
              )}
              {ds.slice(started.length).map(row)}
            </ul>
          </section>
        );
      });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Show dates as" className="flex rounded-[9px] border border-line-strong bg-surface p-0.5">
          {(
            [
              ['list', 'List', List],
              ['calendar', 'Calendar', CalendarDays],
            ] as const
          ).map(([value, text, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => pickView(value)}
              className={cn(
                'flex min-h-10 items-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium md:min-h-8',
                view === value ? 'bg-ink text-inverse' : 'text-muted hover:text-ink',
              )}
            >
              <Icon className="size-4" aria-hidden /> {text}
            </button>
          ))}
        </div>
        <Button onClick={exportIcs} disabled={!ahead.length}>
          <Download aria-hidden /> Add to calendar
        </Button>
      </div>

      {view === 'calendar' ? (
        <KeyDatesCalendar items={items} today={today} renderRow={row} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={showPast}
              onClick={() => setShowPast((v) => !v)}
              className="flex min-h-9 items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"
            >
              {showPast ? 'Hide' : 'Show'} past <ChevronDown className={cn('size-4 transition-transform', showPast && 'rotate-180')} aria-hidden />
            </button>
          </div>

          <div className="flex flex-col gap-2">{groups(showPast ? items : ahead)}</div>
          {ahead.length === 0 && <p className="m-0 text-[13px] text-muted">Nothing coming up. NUS adds new dates once it publishes them.</p>}
        </>
      )}

      {lookOut.length > 0 && (
        <Card aria-labelledby="look-out" className="flex flex-col gap-2">
          <CardTitle id="look-out">To look out for</CardTitle>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {lookOut.map((l) => (
              <li key={l.id} className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
                <b>{l.title}</b>
                <span className="text-muted">
                  {label(l.semId)} · {l.hint}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        <button
          type="button"
          aria-expanded={adding}
          onClick={() => setAdding((v) => !v)}
          className="flex min-h-9 items-center gap-1.5 self-start text-[13px] font-medium text-accent"
        >
          <Plus className="size-4" aria-hidden /> Add your own
        </button>
        {adding && (
          <form onSubmit={addOwn} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px_auto] sm:items-end">
            <Field label="What">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} placeholder="e.g. Submit mapping form" />
            </Field>
            <Field label="Date">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Button type="submit" variant="primary" disabled={!title.trim() || !date}>
              Add
            </Button>
          </form>
        )}
      </div>

      <p className="m-0 flex flex-wrap items-center gap-x-3 text-xs text-muted">
        From NUS Registrar calendars. Check NUS for changes.
        {academicCalendar.sources.map(([name, url]) => (
          <a key={url} href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 text-accent md:min-h-8">
            {name} <ExternalLink className="size-3" aria-hidden />
          </a>
        ))}
      </p>
    </div>
  );
}
