import type { Semester } from '@plannerpromax/domain';
import { academicCalendar, holidayNames, semesterCalendar, type AcademicCalendar } from '@/lib/academic-calendar';
import { dayNumber, isoOf, sgt, teachingWeek } from './next-class';

export interface OwnExam {
  code: string;
  /** The instant it starts, as NUSMods gives it. */
  date: string;
  duration: number;
  colour: string;
}

/** Something on the way to the end of the semester. Days are whole days since 1970, both ends included. */
export interface Mark {
  kind: 'recess' | 'reading' | 'exams' | 'holiday' | 'exam';
  title: string;
  detail: string;
  from: number;
  to: number;
  colour?: string;
}

export interface Progress {
  start: number;
  /** The student's own last exam, or the end of the exam period when no exam date is listed. */
  end: number;
  today: number;
  /** "Week 6", "Recess week", "Vacation, week 4". */
  label: string;
  /** "AY26/27 Sem 2". */
  term: string;
  /** "78 days to your last exam". */
  toGo: string;
  marks: Mark[];
  /** Another semester is running, so the plan's current semester is out of date. */
  outdated?: boolean;
  /** No classes today: recess or a holiday. */
  resting: boolean;
}

const fmt = (o: Intl.DateTimeFormatOptions) => (day: number) => new Date(day * 86_400_000).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o }).replace(',', '');
/** "Mon 8 Feb" */
export const dayLabel = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
/** "8 Feb" */
export const dateLabel = fmt({ day: 'numeric', month: 'short' });

const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
export const away = (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);
export const examClock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Singapore', hour: '2-digit', minute: '2-digit' });
export const examDay = (iso: string) => sgt(new Date(iso)).dayNumber;

const termName = (year: string | number, type: number) => `AY${String(year).slice(2, 4)}/${String(Number(String(year).slice(0, 4)) + 1).slice(2, 4)} Sem ${type}`;

/** How far through a semester the student is, and what lies on the way. Null when NUS has not published its dates. */
export function semesterProgress(semester: Semester, exams: readonly OwnExam[], now: Date, calendar: AcademicCalendar = academicCalendar): Progress | null {
  const cal = semesterCalendar(semester, calendar);
  if (!cal) return null;
  const today = sgt(now).dayNumber;
  const start = dayNumber(cal.classesStart);
  const [recess, reading, period] = [cal.recess, cal.reading, cal.exams].map((r) => r.map(dayNumber) as [number, number]) as [[number, number], [number, number], [number, number]];
  const end = exams.length ? Math.max(...exams.map((e) => examDay(e.date)), reading[1]) : period[1];

  const band = (kind: Mark['kind'], title: string, [from, to]: [number, number]): Mark => ({ kind, title, from, to, detail: `${dayLabel(from)} to ${dayLabel(to)}` });
  const names = holidayNames(calendar);
  const marks: Mark[] = [
    band('recess', 'Recess week', recess),
    band('reading', 'Reading week', reading),
    band('exams', 'Exams', period),
    ...[...names].map(([iso, title]): Mark => {
      const d = dayNumber(iso);
      return { kind: 'holiday', title, from: d, to: d, detail: `${dayLabel(d)}, no classes` };
    }),
    ...exams.map((e): Mark => {
      const d = examDay(e.date);
      return {
        kind: 'exam',
        title: `${e.code} exam`,
        from: d,
        to: d,
        colour: e.colour,
        detail: `${dayLabel(d)}, ${examClock(e.date)}${d >= today ? ` · ${away(d - today)}` : ''}`,
      };
    }),
  ]
    .filter((m) => m.from >= start && m.from <= end)
    .sort((a, b) => a.from - b.from || b.to - a.to);

  const base = { start, end, today, marks, term: termName(semester.nusmodsYear, semester.type) };
  if (today < start || today > period[1]) {
    // Between semesters: which vacation it is, and when classes are back.
    const terms = Object.entries(calendar.years).flatMap(([year, y]) =>
      [y.sem1 && { year, type: 1, ...y.sem1 }, y.sem2 && { year, type: 2, ...y.sem2 }].filter((t) => t !== undefined),
    );
    const iso = isoOf(today);
    const off = terms.find((t) => t.vacation && iso >= t.vacation[0] && iso <= t.vacation[1]);
    const running = terms.find((t) => iso >= t.classesStart && iso <= t.exams[1]);
    if (running && today > period[1])
      return { ...base, label: `${base.term} is over`, term: `Sem ${running.type} is on`, toGo: 'Change your current semester in Settings', outdated: true, resting: false };
    const next =
      today < start
        ? { type: semester.type, classesStart: cal.classesStart }
        : terms.filter((t) => t.classesStart > iso).sort((a, b) => a.classesStart.localeCompare(b.classesStart))[0];
    return {
      ...base,
      label: off ? `Vacation, week ${Math.floor((today - dayNumber(off.vacation![0])) / 7) + 1}` : running ? 'Not started yet' : 'Vacation',
      term: off ? termName(off.year, off.type) : base.term,
      toGo: next ? `Sem ${next.type} starts ${away(dayNumber(next.classesStart) - today)}` : 'Semester done',
      resting: false,
    };
  }
  const week = teachingWeek(today, cal);
  const now_ = marks.find((m) => m.kind !== 'holiday' && m.kind !== 'exam' && today >= m.from && today <= m.to);
  const left = end - today;
  return {
    ...base,
    label: week !== null ? `Week ${week}` : (now_?.title ?? 'Exams'),
    toGo:
      left < 0
        ? 'Semester done'
        : exams.length
          ? left === 0
            ? 'Last exam today'
            : `${plural(left)} to your last exam`
          : left === 0
            ? 'Last day of exams'
            : `${plural(left)} to the end of exams`,
    resting: now_?.kind === 'recess' || names.has(isoOf(today)),
  };
}

/** What to list when a mark is pointed at: everything at or right beside it, or all that falls inside a band. `x` places a day on the path. */
export function nearby(marks: readonly Mark[], mark: Mark, x: (day: number) => number, reach = 18): Mark[] {
  const at = (m: Mark) => x(m.from + 0.5);
  const wide = (m: Mark) => m.to > m.from;
  const others = marks.filter(
    (m) =>
      m === mark || (wide(mark) ? !wide(m) && m.from >= mark.from && m.from <= mark.to : wide(m) ? mark.from >= m.from && mark.from <= m.to : Math.abs(at(m) - at(mark)) <= reach),
  );
  return others.sort((a, b) => Number(wide(b)) - Number(wide(a)) || a.from - b.from);
}
