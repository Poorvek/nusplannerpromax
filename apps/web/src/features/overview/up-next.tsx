import type { Plan, Semester } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { CalendarDays, GraduationCap } from 'lucide-react';
import { nextKeyDate, nextKeyDates, shortDate } from '@/features/explore/key-dates';
import { examOf, useSemesterLessons } from '@/features/timetable/use-semester-lessons';
import { holidayDates, semesterCalendar } from '@/lib/academic-calendar';
import { cn } from '@/lib/utils';
import { examCountdown, type TeachingTerm } from './next-class';

/** The semester's teaching dates, when published. */
export function termOf(semester: Semester): TeachingTerm | undefined {
  const cal = semesterCalendar(semester);
  return cal && { classesStart: cal.classesStart, recess: cal.recess, reading: cal.reading, holidays: holidayDates() };
}

export interface UpNextItem {
  key: 'date' | 'exam';
  text: string;
  /** The dates after it, shown where there is room. */
  then?: string[];
}

/** The next NUS key date and the nearest exam, as short lines for the alert pill. The next class has its own card on Home. */
export function useUpNext(plan: Plan, semester: Semester, semesters: readonly Semester[]): UpNextItem[] {
  const { codes, loaded } = useSemesterLessons(plan, semester);
  const [key, ...rest] = nextKeyDates(plan, semesters, new Date(), 3);
  const exams = codes.flatMap((code) => {
    const date = examOf(loaded[code], semester)?.date;
    return date ? [{ code, date }] : [];
  });
  const exam = examCountdown(exams);
  return [
    ...(key ? [{ key: 'date' as const, text: `${key.title} · ${shortDate(key.date)} · ${inDays(key.inDays)}`, then: rest.map((d) => `${d.title} · ${shortDate(d.date)}`) }] : []),
    ...(exam ? [{ key: 'exam' as const, text: exam }] : []),
  ];
}

const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

/** The next NUS key date and nearest exam. Hidden when there is nothing to show. */
export function UpNext({ plan, semester, semesters, className }: { plan: Plan; semester: Semester; semesters: readonly Semester[]; className?: string }) {
  const { codes, loaded } = useSemesterLessons(plan, semester);
  const key = nextKeyDate(plan, semesters, new Date());
  const exams = codes.flatMap((code) => {
    const date = examOf(loaded[code], semester)?.date;
    return date ? [{ code, date }] : [];
  });
  const exam = examCountdown(exams);
  if (!exam && !key) return null;
  return (
    <div className={cn('flex flex-col gap-2 rounded-xl border border-line bg-surface px-3.5 py-3 text-[13px]', className)}>
      {key && (
        <p className="m-0 flex items-start gap-2.5">
          <CalendarDays className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            {key.title} · {shortDate(key.date)} · {inDays(key.inDays)}
          </span>
          <Link to="/explore" className="-my-2.5 shrink-0 py-2.5 font-medium text-accent">
            All dates
          </Link>
        </p>
      )}
      {exam && (
        <p className="m-0 flex items-start gap-2.5">
          <GraduationCap className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span>{exam}</span>
        </p>
      )}
    </div>
  );
}
