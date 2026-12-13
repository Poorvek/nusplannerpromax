import type { Plan, Semester } from '@plannerpromax/domain';
import windows from '../../../../../config/application-windows.json';
import { academicCalendar, type AcademicCalendar, type DateRange } from '@/lib/academic-calendar';
import { sepFacultyOf } from '../exchange/sep';

export type KeyDateKind = 'classes' | 'break' | 'exams' | 'coursereg' | 'deadline' | 'holiday' | 'plan' | 'mine';

export interface KeyDate {
  id: string;
  /** yyyy-mm-dd, or yyyy-mm-ddThh:mm (Singapore time) when there is a time. */
  date: string;
  end?: string;
  title: string;
  kind: KeyDateKind;
  semId?: string;
  note?: string;
  /** Own tasks only. */
  done?: boolean;
}

/** A reminder with no exact date, tied to a semester. */
export interface LookOut {
  id: string;
  title: string;
  semId: string;
  hint: string;
}

export interface KeyDateOptions {
  now: Date;
  /** The student's own exams, as NUSMods gives them (ISO instants). */
  exams?: { code: string; date: string }[];
  showPast?: boolean;
}

const SGT_OFFSET = 8 * 3_600_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

const day = (iso: string) => iso.slice(0, 10);
const dayNumber = (iso: string) => Math.floor(Date.parse(`${day(iso)}T00:00:00Z`) / DAY_MS);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${day(iso)}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Today in Singapore as yyyy-mm-dd. */
export const todaySgt = (now: Date) => new Date(now.getTime() + SGT_OFFSET).toISOString().slice(0, 10);

/** "11 Jan" */
export const shortDate = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

const range = (r: DateRange) => ({ date: r[0], end: r[1] });

/** A NUSMods exam instant as Singapore wall-clock yyyy-mm-ddThh:mm. */
const examLocal = (instant: string) => new Date(Date.parse(instant) + SGT_OFFSET).toISOString().slice(0, 16);

type RuleDate = [number, string];
interface WindowSpec {
  title?: string;
  exact?: Record<string, { range: [string, string]; selfSourced?: string; rough: boolean }>;
  rule: { range: [RuleDate, RuleDate]; selfSourced?: RuleDate; rough: boolean };
}
const windowSpecs = windows as unknown as Record<string, WindowSpec>;

interface AppWindow {
  range: [string, string];
  selfSourced?: string;
  rough: boolean;
}

/** The application window for a semester: exact dates for that academic year when known, else the usual rule. */
function windowFor(key: string, ayStart: number): AppWindow {
  const spec = windowSpecs[key]!;
  const exact = spec.exact?.[ayStart];
  if (exact) return exact;
  const at = ([years, md]: RuleDate) => `${ayStart + years}-${md}`;
  return { range: [at(spec.rule.range[0]), at(spec.rule.range[1])], selfSourced: spec.rule.selfSourced && at(spec.rule.selfSourced), rough: spec.rule.rough };
}

/** Which SoC internship cycle an internship follows, or null when it has no dated window here. */
function internshipCycle(plan: Plan, i: Plan['internships'][number], sem: Semester | undefined) {
  if (!sem || sem.type === 3) return null;
  const text = `${i.code} ${i.name}`;
  const dtlp = /\bIS4010\b|DTLP/i.test(text);
  const atap = /\bCP3880\b|ATAP/i.test(text);
  if (!dtlp && !atap && sepFacultyOf(plan) !== 'SoC') return null;
  return { title: dtlp ? 'DTLP applications' : atap ? 'ATAP applications' : 'Internship applications (ATAP/DTLP cycle)' };
}

/** Dated application windows for the plan's exchange and internship semesters. */
function applicationDates(plan: Plan, semesters: readonly Semester[]): KeyDate[] {
  const out: KeyDate[] = [];
  const note = (s: Semester, rough: boolean) => `For ${s.label}${rough ? ' · about' : ''}`;
  const push = (id: string, title: string, s: Semester, w: AppWindow, selfSourced = false) => {
    const [a, b] = w.range;
    out.push({ id, date: selfSourced ? w.selfSourced! : a, ...(selfSourced ? {} : { end: b }), title, kind: 'deadline', semId: s.id, note: note(s, w.rough) });
  };
  for (const sem of plan.exchangeSems) {
    const s = semesters.find((x) => x.id === sem);
    if (!s || s.type === 3) continue;
    const ay = Number(s.nusmodsYear.slice(0, 4));
    push(`apply:exchange1:${sem}`, windows['exchange-round1'].title, s, windowFor('exchange-round1', ay));
    if (s.type === 2) push(`apply:exchange2:${sem}`, windows['exchange-round2'].title, s, windowFor('exchange-round2', ay));
  }
  for (const i of plan.internships) {
    const s = semesters.find((x) => x.id === i.sem);
    const cycle = internshipCycle(plan, i, s);
    if (!s || !cycle) continue;
    const w = windowFor(s.type === 1 ? 'intern-sem1' : 'intern-sem2', Number(s.nusmodsYear.slice(0, 4)));
    push(`apply:intern:${i.id}`, cycle.title, s, w);
    if (w.selfSourced) push(`apply:intern-self:${i.id}`, `${cycle.title.replace(' applications', '')}: self-sourced request due`, s, w, true);
  }
  return out;
}

export function keyDates(plan: Plan, semesters: readonly Semester[], calendar: AcademicCalendar, opts: KeyDateOptions): KeyDate[] {
  const out = new Map<string, KeyDate>();
  const add = (d: KeyDate) => out.set(d.id, d);
  const spans: DateRange[] = [];

  for (const s of semesters) {
    if (plan.exchangeSems.includes(s.id)) continue;
    const year = calendar.years[s.nusmodsYear.slice(0, 4)];
    if (!year) continue;

    if (s.type === 3) {
      const used = plan.modules.some((m) => m.sem === s.id) || plan.internships.some((i) => i.sem === s.id);
      if (!used) continue;
      for (const [key, name] of [
        ['st1', 'Special term 1'],
        ['st2', 'Special term 2'],
      ] as const) {
        const t = year[key];
        if (!t) continue;
        spans.push(t.term);
        add({ id: `classes:${s.id}:${key}`, ...range(t.term), title: `${name} runs`, kind: 'classes', semId: s.id, note: s.label });
        add({ id: `drop:${s.id}:${key}`, date: t.wGrade[1], title: `Drop without an F: by ${shortDate(t.wGrade[1])}`, kind: 'deadline', semId: s.id, note: `${name}, ${s.label}` });
      }
      continue;
    }

    const c = year[s.type === 1 ? 'sem1' : 'sem2'];
    if (!c) continue;
    spans.push([c.classesStart, c.exams[1]]);
    add({ id: `start:${s.id}`, date: c.classesStart, title: 'Classes start', kind: 'classes', semId: s.id, note: s.label });
    add({ id: `recess:${s.id}`, ...range(c.recess), title: 'Recess week', kind: 'break', semId: s.id, note: s.label });
    add({ id: `reading:${s.id}`, ...range(c.reading), title: 'Reading week', kind: 'break', semId: s.id, note: s.label });
    add({ id: `exams:${s.id}`, ...range(c.exams), title: 'Exam period', kind: 'exams', semId: s.id, note: s.label });
    add({ id: `drop:${s.id}`, date: c.wGrade[1], title: `Drop without an F: by ${shortDate(c.wGrade[1])}`, kind: 'deadline', semId: s.id, note: s.label });
    for (const [i, r] of (c.courseReg ?? []).entries()) {
      add({
        id: `coursereg:${s.id}:${i}`,
        date: r.start,
        end: r.end,
        title: r.title,
        kind: 'coursereg',
        semId: s.id,
        note: r.results ? `Results ${shortDate(r.results)}` : s.label,
      });
    }
  }

  // University holidays that fall during the student's terms.
  for (const year of Object.values(calendar.years)) {
    for (const [name, date] of year.holidays) {
      if (spans.some(([a, b]) => date >= a && date <= b)) add({ id: `holiday:${date}`, date, title: name, kind: 'holiday' });
    }
  }

  for (const d of applicationDates(plan, semesters)) add(d);

  for (const e of opts.exams ?? []) add({ id: `exam:${e.code}`, date: examLocal(e.date), title: `${e.code} exam`, kind: 'exams' });
  for (const t of plan.tasks) add({ id: t.id, date: t.date, title: t.title, kind: 'mine', semId: t.sem ?? undefined, done: t.done });

  const cutoff = addDays(todaySgt(opts.now), -7);
  return [...out.values()].filter((d) => opts.showPast || day(d.end ?? d.date) >= cutoff).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/** Plan-based reminders with no exact date, for semesters that have not happened yet. */
export function lookOutFor(plan: Plan, semesters: readonly Semester[], calendar: AcademicCalendar = academicCalendar): LookOut[] {
  const current = semesters.findIndex((s) => s.id === plan.currentSem);
  const label = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;
  const later = (id: string) => (semesters.find((s) => s.id === id)?.index ?? -1) >= current;
  const out: LookOut[] = [];
  // NUS publishes each CourseReg schedule a few months ahead: Semester 1 by end May, Semester 2 by end November.
  const next = semesters.find((s) => s.index > current && s.type !== 3 && !plan.exchangeSems.includes(s.id));
  const year = next && calendar.years[next.nusmodsYear.slice(0, 4)];
  if (next && !(next.type === 1 ? year?.sem1 : year?.sem2)?.courseReg?.length) {
    out.push({ id: `coursereg:${next.id}`, semId: next.id, title: `CourseReg for ${next.label}`, hint: `NUS posts the dates by ${next.type === 1 ? 'end May' : 'end November'}` });
  }
  for (const sem of plan.exchangeSems.filter(later)) {
    out.push({ id: `mapping:${sem}`, semId: sem, title: `Course mapping for ${label(sem)}`, hint: 'Usually a few months before you go' });
  }
  for (const i of plan.internships.filter((x) => later(x.sem))) {
    if (
      internshipCycle(
        plan,
        i,
        semesters.find((s) => s.id === i.sem),
      )
    )
      continue;
    out.push({ id: `intern:${i.id}`, semId: i.sem, title: `Apply for ${i.name || 'internship'}`, hint: 'Many open 6 to 9 months before' });
  }
  return out.sort((a, b) => (semesters.find((s) => s.id === a.semId)?.index ?? 0) - (semesters.find((s) => s.id === b.semId)?.index ?? 0));
}

/** The next dated item that is still ahead, ignoring holidays. For the Home page. */
export function nextKeyDate(
  plan: Plan,
  semesters: readonly Semester[],
  now: Date,
  calendar: AcademicCalendar = academicCalendar,
): { title: string; date: string; inDays: number } | null {
  const today = todaySgt(now);
  const next = keyDates(plan, semesters, calendar, { now }).find((d) => d.kind !== 'holiday' && !(d.kind === 'mine' && d.done) && day(d.date) >= today);
  return next ? { title: next.title, date: next.date, inDays: dayNumber(next.date) - dayNumber(today) } : null;
}

/** One .ics file with all-day events, or timed events when a time is known. */
export function keyDatesToIcs(items: readonly KeyDate[], calendarName: string, now: Date): string {
  const compact = (iso: string) => iso.replace(/[-:]/g, '');
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const esc = (t: string) => t.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const utc = (local: string) => `${compact(new Date(Date.parse(`${local}:00Z`) - SGT_OFFSET).toISOString().slice(0, 19))}Z`;
  const events = items.map((d) => {
    const timed = d.date.includes('T');
    const when = timed
      ? [`DTSTART:${utc(d.date)}`, `DTEND:${d.end?.includes('T') ? utc(d.end) : utc(new Date(Date.parse(`${d.date}:00Z`) + 3_600_000).toISOString().slice(0, 16))}`]
      : [`DTSTART;VALUE=DATE:${compact(d.date)}`, `DTEND;VALUE=DATE:${compact(addDays(d.end ?? d.date, 1))}`];
    return [
      'BEGIN:VEVENT',
      `UID:${d.id}@plannerpromax`,
      `DTSTAMP:${stamp}`,
      ...when,
      `SUMMARY:${esc(d.title)}`,
      ...(d.note ? [`DESCRIPTION:${esc(d.note)}`] : []),
      'END:VEVENT',
    ].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlannerProMax//EN', `X-WR-CALNAME:${esc(calendarName)}`, ...events, 'END:VCALENDAR'].join('\r\n');
}
