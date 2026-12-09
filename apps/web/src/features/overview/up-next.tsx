import type { Plan, Semester } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { CalendarClock, CalendarDays, GraduationCap } from 'lucide-react';
import { nextKeyDate, shortDate } from '@/features/explore/key-dates';
import { nusmodsSem, useSemesterLessons } from '@/features/timetable/use-semester-lessons';
import { examCountdown, nextClass, teachingOver } from './next-class';

/** Next lesson, nearest exam and the next NUS key date. Hidden when there is nothing to show. */
export function UpNext({ plan, semester, semesters }: { plan: Plan; semester: Semester; semesters: readonly Semester[] }) {
  const { codes, loaded, chosen } = useSemesterLessons(plan, semester);
  const key = nextKeyDate(plan, semesters, new Date());
  const exams = codes.flatMap((code) => {
    const l = loaded[code];
    const date = l?.status === 'ready' ? l.detail.semesterData.find((d) => d.semester === nusmodsSem(semester))?.examDate : undefined;
    return date ? [{ code, date }] : [];
  });
  const exam = examCountdown(exams);
  const next = teachingOver(exams) ? null : nextClass(chosen);
  if (!next && !exam && !key) return null;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-3.5 py-3 text-[13px]">
      {next && (
        <p className="m-0 flex items-start gap-2.5">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span>
            <b>Next:</b> {next.text}
          </span>
        </p>
      )}
      {key && (
        <p className="m-0 flex items-start gap-2.5">
          <CalendarDays className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            {key.title} · {shortDate(key.date)} · {key.inDays === 0 ? 'today' : key.inDays === 1 ? 'tomorrow' : `in ${key.inDays} days`}
          </span>
          <Link to="/explore" className="shrink-0 font-medium text-accent">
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
