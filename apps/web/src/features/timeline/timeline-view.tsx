import type { Plan, Semester } from '@plannermax/domain';
import { CalendarPlus, Check, ChevronDown, Download, ExternalLink, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { cn, newId } from '@/lib/utils';

type Task = Plan['tasks'][number];

const calendarUrl = (startYear: number) => `https://nus.edu.sg/registrar/docs/default-source/calendar/ay${startYear}-${startYear + 1}.pdf`;
const COURSEREG_URL = 'https://nus.edu.sg/coursereg/';

/** Things most students need to do, offered as one-tap starting points. */
function suggestions(plan: Plan, upcoming: Semester[]): { title: string; sem: string }[] {
  const out: { title: string; sem: string }[] = [];
  for (const s of upcoming.slice(0, 2)) if (s.type !== 3) out.push({ title: `CourseReg for ${s.label}`, sem: s.id });
  for (const sem of plan.exchangeSems) {
    const host = plan.exchangeHosts[sem];
    const label = upcoming.find((s) => s.id === sem)?.label ?? sem;
    out.push({ title: `Exchange application${host ? ` (${host})` : ''}`, sem });
    out.push({ title: `Submit course mappings for ${label}`, sem });
  }
  for (const i of plan.internships) out.push({ title: `Apply for ${i.name || 'internship'}`, sem: i.sem });
  const have = new Set(plan.tasks.map((t) => t.title));
  return out.filter((x) => !have.has(x.title));
}

function toIcs(tasks: Task[], planName: string): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const esc = (t: string) => t.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const events = tasks.map((t) => {
    const d = t.date.replace(/-/g, '');
    const next = new Date(`${t.date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const end = next.toISOString().slice(0, 10).replace(/-/g, '');
    return ['BEGIN:VEVENT', `UID:${t.id}@plannermax`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${end}`, `SUMMARY:${esc(t.title)}`, 'END:VEVENT'].join(
      '\r\n',
    );
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlannerMax//EN', `X-WR-CALNAME:${esc(planName)}`, ...events, 'END:VCALENDAR'].join('\r\n');
}

export function TimelineView() {
  const { plan, semesters } = usePlan();
  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  const upcoming = semesters.filter((s) => s.index >= currentIndex);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [sem, setSem] = useState<string>(plan.currentSem);
  const [showPast, setShowPast] = useState(false);
  const dateRef = useRef<HTMLInputElement>(null);
  const today = new Date().toISOString().slice(0, 10);
  const ideas = suggestions(plan, upcoming);
  const years = [...new Set(upcoming.map((s) => Number(s.nusmodsYear.slice(0, 4))))];

  const update = (reason: string, fn: (d: Plan) => void) => void plans.update(plan.id, reason, fn);

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date) return;
    update(`Added ${title.trim()}`, (d) => void d.tasks.push({ id: newId(), title: title.trim(), date, sem, done: false }));
    setTitle('');
    setDate('');
  }

  function exportIcs() {
    const blob = new Blob([toIcs(plan.tasks, plan.name)], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${plan.name.replace(/[^\w-]+/g, '-').toLowerCase()}-deadlines.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const tasksFor = (id: string | null) => plan.tasks.filter((t) => t.sem === id).sort((a, b) => a.date.localeCompare(b.date));
  const rail = showPast ? semesters : upcoming;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Timeline</p>
          <h1 className="m-0 text-2xl font-semibold tracking-tight md:text-[28px]">Deadlines and semesters</h1>
        </div>
        <Button disabled={!plan.tasks.length} onClick={exportIcs}>
          <Download aria-hidden /> Add to calendar (.ics)
        </Button>
      </header>

      <Card aria-labelledby="add-title" className="flex flex-col gap-3">
        <CardTitle id="add-title">Add a deadline</CardTitle>
        {ideas.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {ideas.map((i) => (
              <button
                key={i.title}
                type="button"
                onClick={() => {
                  setTitle(i.title);
                  setSem(i.sem);
                  dateRef.current?.focus();
                }}
                className="flex min-h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-[13px]"
              >
                <CalendarPlus className="size-3.5" aria-hidden /> {i.title}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px_150px_auto] sm:items-end">
          <Field label="What">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} placeholder="e.g. Submit mapping form" />
          </Field>
          <Field label="Due">
            <Input ref={dateRef} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Semester">
            <Select value={sem} onChange={(e) => setSem(e.target.value)}>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="primary" disabled={!title.trim() || !date}>
            Add
          </Button>
        </form>
        <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {years.slice(0, 3).map((y) => (
            <a key={y} href={calendarUrl(y)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent">
              NUS calendar AY{y}/{String(y + 1).slice(2)} <ExternalLink className="size-3" aria-hidden />
            </a>
          ))}
          <a href={COURSEREG_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent">
            CourseReg schedule <ExternalLink className="size-3" aria-hidden />
          </a>
        </p>
      </Card>

      {currentIndex > 0 && (
        <button
          type="button"
          aria-expanded={showPast}
          onClick={() => setShowPast((v) => !v)}
          className="flex min-h-9 items-center gap-1 self-start text-[13px] font-medium text-muted hover:text-ink"
        >
          {showPast ? 'Hide' : 'Show'} past semesters <ChevronDown className={cn('size-4 transition-transform', showPast && 'rotate-180')} aria-hidden />
        </button>
      )}

      <ol className="m-0 flex list-none flex-col p-0">
        {rail.map((s) => {
          const units = plan.modules.filter((m) => m.sem === s.id).reduce((n, m) => n + m.units, 0) + plan.slots.filter((x) => x.sem === s.id).reduce((n, x) => n + x.units, 0);
          const tasks = tasksFor(s.id);
          const internship = plan.internships.find((i) => i.sem === s.id);
          const isNow = s.id === plan.currentSem;
          if (s.type === 3 && !units && !tasks.length) return null;
          return (
            <li key={s.id} className="relative flex gap-3 pb-5 last:pb-0">
              <span aria-hidden className="absolute left-[7px] top-5 bottom-0 w-px bg-line" />
              <span
                aria-hidden
                className={cn(
                  'relative mt-1.5 size-[15px] shrink-0 rounded-full border-2',
                  isNow ? 'border-accent bg-accent' : s.index < currentIndex ? 'border-ink bg-ink' : 'border-line-strong bg-surface',
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <b>{s.label}</b>
                  <span className="text-[13px] text-muted">
                    {s.academicLabel} · {units}u
                  </span>
                  {isNow && <Badge tone="accent">Now</Badge>}
                  {plan.exchangeSems.includes(s.id) && <Badge>Exchange{plan.exchangeHosts[s.id] ? `: ${plan.exchangeHosts[s.id]}` : ''}</Badge>}
                  {internship && <Badge>{internship.name || 'Internship'}</Badge>}
                </div>
                {tasks.length > 0 && (
                  <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
                    {tasks.map((t) => {
                      const overdue = !t.done && t.date < today;
                      return (
                        <li key={t.id} className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-line bg-surface px-2.5 text-[13px]">
                          <button
                            type="button"
                            aria-pressed={t.done}
                            aria-label={`Mark ${t.title} ${t.done ? 'not done' : 'done'}`}
                            onClick={() => update(t.done ? 'Reopened task' : 'Completed task', (d) => void (d.tasks.find((x) => x.id === t.id)!.done = !t.done))}
                            className={cn('flex size-6 shrink-0 items-center justify-center rounded-md border', t.done ? 'border-good bg-good text-white' : 'border-line-strong')}
                          >
                            {t.done && <Check className="size-3.5" aria-hidden />}
                          </button>
                          <span className={cn('min-w-0 flex-1', t.done && 'text-muted line-through')}>{t.title}</span>
                          <span className={cn('shrink-0', overdue ? 'font-semibold text-bad' : 'text-muted')}>
                            {new Date(`${t.date}T00:00:00`).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${t.title}`}
                            onClick={() => update('Deleted task', (d) => void (d.tasks = d.tasks.filter((x) => x.id !== t.id)))}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
