import type { Plan, Semester } from '@plannerpromax/domain';
import windows from '../../../../../config/application-windows.json';
import { academicCalendar, type AcademicCalendar, type DateRange } from '@/lib/academic-calendar';
import { sepFacultyOf } from '../exchange/sep';

export type KeyDateKind = 'classes' | 'break' | 'exams' | 'results' | 'coursereg' | 'deadline' | 'holiday' | 'plan' | 'mine';

export interface KeyDate {
  id: string;
  /** yyyy-mm-dd, or yyyy-mm-ddThh:mm (Singapore time) when there is a time. */
  date: string;
  end?: string;
  title: string;
  kind: KeyDateKind;
  semId?: string;
  note?: string;
  /** NUS hasn't given an exact date. */
  rough?: boolean;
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
  /** Programme name, e.g. ATAP, used for the title when there is none. */
  name?: string;
  /** One date (apply by, closes) rather than a range. */
  deadline?: boolean;
  /** Exchange only: the round is for this semester type alone. */
  sem?: number;
  exact?: Record<string, { range: [string, string]; selfSourced?: string; rough: boolean }>;
  rule: { range: [RuleDate, RuleDate]; selfSourced?: RuleDate; rough: boolean };
}
interface Profile {
  exchange?: { none?: string; round1?: WindowSpec; round2?: WindowSpec };
  internship?: { none?: boolean; sem1?: WindowSpec; sem2?: WindowSpec; special?: WindowSpec; programmes?: { match: string; name: string }[] };
}
const config = windows as unknown as {
  map: { degree: Record<string, string>; sepFaculty: Record<string, string> };
  noc: { match: string; sem1: WindowSpec; sem2: WindowSpec };
  default: Required<Pick<Profile, 'exchange' | 'internship'>>;
} & Record<string, Profile>;

interface AppWindow {
  range: [string, string];
  selfSourced?: string;
  rough: boolean;
}

/** The profile for a plan's faculty, from its degree id, else its SEP faculty. One place maps both. */
export function windowProfileOf(plan: Pick<Plan, 'degreeId' | 'sepFaculty'>): string {
  const id = (plan.degreeId ?? '').replace(/^chs-/, '');
  const prefix = Object.keys(config.map.degree)
    .filter((p) => id.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  return (prefix && config.map.degree[prefix]) || config.map.sepFaculty[sepFacultyOf(plan)] || 'default';
}

/** The application window for a semester: exact dates for that academic year when known, else the usual rule. */
function windowFor(spec: WindowSpec, ayStart: number): AppWindow {
  const exact = spec.exact?.[ayStart];
  if (exact) return exact;
  const at = ([years, md]: RuleDate) => `${ayStart + years}-${md}`;
  return { range: [at(spec.rule.range[0]), at(spec.rule.range[1])], selfSourced: spec.rule.selfSourced && at(spec.rule.selfSourced), rough: spec.rule.rough };
}

type Intern = Plan['internships'][number];
const internText = (i: Intern) => `${i.code} ${i.name}`;

/** The internship window for an internship's semester, or null when its faculty has none. NOC applications run on their own dates. */
function internshipWindow(plan: Plan, i: Intern, s: Semester | undefined) {
  if (!s) return null;
  const profile = windowProfileOf(plan);
  const prof = config[profile] ?? {};
  if (prof.internship?.none) return null;
  const key = s.type === 1 ? 'sem1' : s.type === 2 ? 'sem2' : 'special';
  const noc = profile !== 'scale' && key !== 'special' && new RegExp(config.noc.match, 'i').test(internText(i));
  const spec = noc ? config.noc[key] : (prof.internship?.[key] ?? config.default.internship[key]!);
  const named = prof.internship?.programmes?.find((p) => new RegExp(p.match, 'i').test(internText(i)))?.name;
  const name = named ?? spec.name;
  const title = named || !spec.title ? `${name ?? 'Internship'} applications` : spec.title;
  return { window: windowFor(spec, Number(s.nusmodsYear.slice(0, 4))), title, selfTitle: `${name ?? 'Internship'}: self-sourced request due`, deadline: !!spec.deadline };
}

/** The exchange windows for a semester, or the faculty's note when it has no exchange. */
function exchangeWindows(plan: Plan, s: Semester): { none?: string; rounds?: { id: number; title: string; window: AppWindow }[] } {
  const prof = config[windowProfileOf(plan)] ?? {};
  if (prof.exchange?.none) return { none: prof.exchange.none };
  const ex = prof.exchange ?? config.default.exchange;
  const ay = Number(s.nusmodsYear.slice(0, 4));
  const rounds = [
    { id: 1, spec: ex.round1, title: 'Exchange applications (Round 1)' },
    { id: 2, spec: ex.round2, title: 'Exchange applications (Round 2)' },
  ];
  return {
    rounds: rounds.flatMap((r) => (r.spec && (!r.spec.sem || r.spec.sem === s.type) ? [{ id: r.id, title: r.spec.title ?? r.title, window: windowFor(r.spec, ay) }] : [])),
  };
}

/** Dated application windows for the plan's exchange and internship semesters. */
function applicationDates(plan: Plan, semesters: readonly Semester[]): KeyDate[] {
  const out: KeyDate[] = [];
  const note = (s: Semester, rough: boolean) => `For ${s.label}${rough ? ' · about' : ''}`;
  const push = (id: string, title: string, s: Semester, w: AppWindow, mode: 'range' | 'single' | 'self' = 'range') => {
    const [a, b] = w.range;
    const date = mode === 'self' ? w.selfSourced! : a;
    out.push({ id, date, ...(mode === 'range' ? { end: b } : {}), title, kind: 'deadline', semId: s.id, note: note(s, w.rough), rough: w.rough });
  };
  for (const sem of plan.exchangeSems) {
    const s = semesters.find((x) => x.id === sem);
    if (!s || s.type === 3) continue;
    for (const r of exchangeWindows(plan, s).rounds ?? []) push(`apply:exchange${r.id}:${sem}`, r.title, s, r.window);
  }
  for (const i of plan.internships) {
    const s = semesters.find((x) => x.id === i.sem);
    const w = internshipWindow(plan, i, s);
    if (!s || !w) continue;
    push(`apply:intern:${i.id}`, w.title, s, w.window, w.deadline ? 'single' : 'range');
    if (w.window.selfSourced) push(`apply:intern-self:${i.id}`, w.selfTitle, s, w.window, 'self');
  }
  return out;
}

/** Faculties outside NUS's S/U notice, which may also release results on their own dates. */
const OWN_RESULTS = ['dentistry', 'law', 'medicine'];
const followsNusResults = (plan: Plan) => !OWN_RESULTS.includes(windowProfileOf(plan));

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
    const beforeW = addDays(c.wGrade[0], -1);
    add({ id: `drop-w:${s.id}`, date: beforeW, title: `Drop without a W: by ${shortDate(beforeW)}`, kind: 'deadline', semId: s.id, note: s.label });
    for (const [title, date] of c.tutorialsStart ?? []) add({ id: `tutorials:${s.id}:${date}`, date, title, kind: 'classes', semId: s.id, note: s.label });
    if (followsNusResults(plan)) {
      if (c.results) add({ id: `results:${s.id}`, date: c.results, title: 'Exam results released', kind: 'results', semId: s.id, note: s.label });
      if (c.suDeclaration) {
        const [date, end] = c.suDeclaration;
        add({ id: `su:${s.id}`, date, end, title: 'S/U declaration', kind: 'deadline', semId: s.id, note: `Closes ${end.slice(11)} on myEduRec · ${s.label}` });
      }
    }
    for (const [i, r] of (c.courseReg ?? []).entries()) {
      add({
        id: `coursereg:${s.id}:${i}`,
        date: r.start,
        end: r.end,
        title: r.title,
        kind: 'coursereg',
        semId: s.id,
        note: r.note ?? s.label,
      });
      if (r.results) add({ id: `coursereg-results:${s.id}:${i}`, date: r.results, title: `${r.title}: results`, kind: 'coursereg', semId: s.id, note: s.label });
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
  // Results days are only added once NUS confirms them.
  const waiting = semesters.find((s) => {
    const c = calendar.years[s.nusmodsYear.slice(0, 4)]?.[s.type === 1 ? 'sem1' : 'sem2'];
    return s.index >= current && s.type !== 3 && !plan.exchangeSems.includes(s.id) && c && !c.results;
  });
  if (waiting && followsNusResults(plan)) {
    out.push({ id: `results:${waiting.id}`, semId: waiting.id, title: `Results for ${waiting.label}`, hint: waiting.type === 1 ? 'Usually late December' : 'Usually early June' });
  }
  for (const sem of plan.exchangeSems.filter(later)) {
    const s = semesters.find((x) => x.id === sem);
    const none = s && exchangeWindows(plan, s).none;
    if (none) out.push({ id: `exchange:${sem}`, semId: sem, title: `Exchange for ${label(sem)}`, hint: none });
    else out.push({ id: `mapping:${sem}`, semId: sem, title: `Course mapping for ${label(sem)}`, hint: 'Usually a few months before you go' });
  }
  for (const i of plan.internships.filter((x) => later(x.sem))) {
    if (
      internshipWindow(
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
export function nextKeyDates(
  plan: Plan,
  semesters: readonly Semester[],
  now: Date,
  count: number,
  calendar: AcademicCalendar = academicCalendar,
): { title: string; date: string; inDays: number }[] {
  const today = todaySgt(now);
  return keyDates(plan, semesters, calendar, { now })
    .filter((d) => d.kind !== 'holiday' && !(d.kind === 'mine' && d.done) && day(d.date) >= today)
    .slice(0, count)
    .map((d) => ({ title: d.title, date: d.date, inDays: dayNumber(d.date) - dayNumber(today) }));
}

/** The first of them, or null when none is left. */
export const nextKeyDate = (plan: Plan, semesters: readonly Semester[], now: Date, calendar?: AcademicCalendar) => nextKeyDates(plan, semesters, now, 1, calendar)[0] ?? null;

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
