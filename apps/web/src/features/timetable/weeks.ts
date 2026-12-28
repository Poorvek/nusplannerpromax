import type { Semester } from '@plannerpromax/domain';
import type { PlacedLesson } from '@plannerpromax/nusmods';
import { holidayNames, semesterCalendar, type SemesterCalendar } from '@/lib/academic-calendar';
import { dayNumber, isoOf, meetsOn, sgt, teachingWeek } from '../overview/next-class';
import { dateLabel } from '../overview/semester-progress';
import { DAYS } from './layout';

/** An exam as a block on the timetable. */
export interface ExamBlock {
  code: string;
  colour: string;
  clash: boolean;
  /** Whole days since 1970, in Singapore. */
  date: number;
  day: string;
  startTime: string;
  endTime: string;
}

export interface DayOff {
  label: string;
  tone: 'rest' | 'good' | 'exams' | 'none';
}

export interface Week {
  /** The day number of its Monday. */
  monday: number;
  /** "Week 6", "Recess week", "Exams". */
  label: string;
  /** "15–19 Feb" */
  range: string;
  dates: Record<string, number>;
  /** Days without classes, with why. A day with an exam is never off. */
  off: Record<string, DayOff>;
  exams: ExamBlock[];
}

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}`;

export function examBlock(exam: { code: string; date: string; duration: number; colour: string; clash: boolean }): ExamBlock {
  const t = sgt(new Date(exam.date));
  return {
    code: exam.code,
    colour: exam.colour,
    clash: exam.clash,
    date: t.dayNumber,
    day: DAYS[t.dayIndex] ?? 'Sunday',
    startTime: hhmm(t.minutes),
    endTime: hhmm(Math.min(t.minutes + exam.duration, 24 * 60 - 1)),
  };
}

const mondayOf = (day: number) => day - sgt(new Date(day * 86_400_000)).dayIndex;

/** The Mondays of a semester's first week and its last week of exams. */
export const weekBounds = (cal: SemesterCalendar): [number, number] => [mondayOf(dayNumber(cal.classesStart)), mondayOf(dayNumber(cal.exams[1]))];

/** The Monday to open on: this week, or from the weekend the one coming, unless there is something on that Saturday. Null outside the semester. */
export function currentMonday(cal: SemesterCalendar, now: Date, saturdayBusy: boolean): number | null {
  const { dayIndex, dayNumber: today } = sgt(now);
  const [first, last] = weekBounds(cal);
  const ahead = dayIndex === 6 || (dayIndex === 5 && !saturdayBusy);
  const monday = today - dayIndex + (ahead && today - dayIndex < last ? 7 : 0);
  return monday >= first && monday <= last ? monday : null;
}

/** One dated week of a semester. */
export function buildWeek(sem: Semester, monday: number, exams: readonly ExamBlock[], loading = false): Week | null {
  const cal = semesterCalendar(sem);
  if (!cal) return null;
  const holidays = holidayNames();
  const within = (day: number, [a, b]: [string, string]) => day >= dayNumber(a) && day <= dayNumber(b);
  const lastExam = Math.max(...exams.map((e) => e.date));
  const reason = (day: number): DayOff | null => {
    const holiday = holidays.get(isoOf(day));
    if (holiday) return { label: holiday, tone: 'rest' };
    if (within(day, cal.recess)) return { label: 'Recess week', tone: 'rest' };
    if (within(day, cal.reading)) return { label: 'Reading week', tone: 'good' };
    if (within(day, cal.exams))
      return loading || !exams.length ? { label: 'Exams', tone: 'exams' } : day > lastExam ? { label: 'Free', tone: 'good' } : { label: 'No exam', tone: 'none' };
    return teachingWeek(day, cal) === null ? { label: 'No classes', tone: 'none' } : null;
  };
  const dates = Object.fromEntries(DAYS.map((d, i) => [d, monday + i]));
  const week = teachingWeek(monday, cal);
  const friday = monday + 4;
  const sameMonth = isoOf(monday).slice(0, 7) === isoOf(friday).slice(0, 7);
  return {
    monday,
    label: week !== null ? `Week ${week}` : within(monday, cal.recess) ? 'Recess week' : within(monday, cal.reading) ? 'Reading week' : 'Exams',
    range: sameMonth ? `${Number(isoOf(monday).slice(8))}–${dateLabel(friday)}` : `${dateLabel(monday)} – ${dateLabel(friday)}`,
    dates,
    off: Object.fromEntries(
      DAYS.flatMap((d, i) => {
        const why = exams.some((e) => e.date === monday + i) ? null : reason(monday + i);
        return why ? [[d, why]] : [];
      }),
    ),
    exams: exams.filter((e) => e.date >= monday && e.date <= monday + 5),
  };
}

/**
 * The lessons that meet in a week, and one lesson of each class that sits it out, such as a tutorial that starts in Week 3.
 * A class whose day is a holiday counts as meeting: the grid already says why it is missing.
 */
export function lessonsIn<T extends PlacedLesson & { code: string }>(lessons: readonly T[], sem: Semester, week: Week): { shown: T[]; away: T[] } {
  const cal = semesterCalendar(sem)!;
  const same = (a: T) => (b: T) => a.code === b.code && a.lessonType === b.lessonType && a.classNo === b.classNo;
  const blocked = (l: T) => Boolean(week.off[l.day]) || week.exams.some((e) => e.day === l.day);
  const shown = lessons.filter((l) => !blocked(l) && meetsOn(l, week.dates[l.day]!, teachingWeek(week.dates[l.day]!, cal) ?? 0));
  const away = lessons.filter((l, i) => lessons.findIndex(same(l)) === i && !shown.some(same(l)) && !lessons.some((o) => same(l)(o) && blocked(o)));
  return { shown, away };
}
