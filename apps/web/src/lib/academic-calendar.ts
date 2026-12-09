import data from '../../../../config/academic-calendar.json';

/** Inclusive date range, ISO yyyy-mm-dd. */
export type DateRange = [string, string];

export interface CourseRegRound {
  title: string;
  /** Singapore time, yyyy-mm-ddThh:mm. */
  start: string;
  end: string;
  results?: string;
}

export interface SemesterCalendar {
  classesStart: string;
  recess: DateRange;
  reading: DateRange;
  exams: DateRange;
  wGrade: DateRange;
  courseReg?: CourseRegRound[];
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
