import data from '../../../../config/academic-calendar.json';

/** Inclusive date range, ISO yyyy-mm-dd. */
export type DateRange = [string, string];

export interface CourseRegRound {
  title: string;
  /** Singapore time, yyyy-mm-ddThh:mm. */
  start: string;
  end: string;
  results?: string;
  note?: string;
}

export interface SemesterCalendar {
  classesStart: string;
  recess: DateRange;
  reading: DateRange;
  exams: DateRange;
  /** From the end of exams to the next semester. */
  vacation?: DateRange;
  wGrade: DateRange;
  courseReg?: CourseRegRound[];
  /** Title and date, when tutorials start later than lectures. */
  tutorialsStart?: [string, string][];
  /** The day exam results are released. */
  results?: string;
  /** From results day to the closing time (Singapore time, yyyy-mm-ddThh:mm). */
  suDeclaration?: [string, string];
}

export interface SpecialTermCalendar {
  term: DateRange;
  wGrade: DateRange;
}

export interface YearCalendar {
  sem1?: SemesterCalendar;
  sem2?: SemesterCalendar;
  st1?: SpecialTermCalendar;
  st2?: SpecialTermCalendar;
  holidays: [string, string][];
}

export interface AcademicCalendar {
  sources: [string, string][];
  /** Keyed by the year the academic year starts in. */
  years: Record<string, YearCalendar>;
}

/** Official NUS dates, copied into config/academic-calendar.json. Years that are missing are simply not shown. */
export const academicCalendar = data as unknown as AcademicCalendar;

/** A regular semester's dates, by the NUSMods year ("2026-2027") and type (1 or 2). Special terms have none here. */
export function semesterCalendar(sem: { nusmodsYear: string; type: number }, calendar: AcademicCalendar = academicCalendar): SemesterCalendar | undefined {
  const year = calendar.years[sem.nusmodsYear.slice(0, 4)];
  return sem.type === 1 ? year?.sem1 : sem.type === 2 ? year?.sem2 : undefined;
}

/** Public holidays and NUS closure days across every year listed, as yyyy-mm-dd. */
export function holidayDates(calendar: AcademicCalendar = academicCalendar): Set<string> {
  return new Set(Object.values(calendar.years).flatMap((y) => (y.holidays ?? []).map(([, date]) => date)));
}

/** Every holiday's names by day, as yyyy-mm-dd. */
export function holidayNames(calendar: AcademicCalendar = academicCalendar): Map<string, string> {
  const out = new Map<string, string>();
  for (const [name, date] of Object.values(calendar.years).flatMap((y) => y.holidays ?? [])) out.set(date, out.has(date) ? `${out.get(date)}, ${name}` : name);
  return out;
}

/** The latest start of classes or end of exams on or before `today` (yyyy-mm-dd): when a plan usually changes. */
export function lastTermMilestone(today: string, calendar: AcademicCalendar = academicCalendar): string | null {
  const dates = Object.values(calendar.years).flatMap((y) => [y.sem1, y.sem2].flatMap((s) => (s ? [s.classesStart, s.exams[1]] : [])));
  return (
    dates
      .filter((d) => d <= today)
      .sort()
      .at(-1) ?? null
  );
}
