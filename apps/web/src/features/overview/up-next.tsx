import type { Plan, Semester } from '@plannerpromax/domain';
import { CalendarClock, GraduationCap } from 'lucide-react';
import { nusmodsSem, useSemesterLessons } from '@/features/timetable/use-semester-lessons';
import { examCountdown, nextClass, teachingOver } from './next-class';

/** Next lesson and nearest exam for the current semester. Hidden when there are no courses. */
export function UpNext({ plan, semester }: { plan: Plan; semester: Semester }) {
  const { codes, loaded, chosen } = useSemesterLessons(plan, semester);
  if (codes.length === 0) return null;
  const exams = codes.flatMap((code) => {
    const l = loaded[code];
    const date = l?.status === 'ready' ? l.detail.semesterData.find((d) => d.semester === nusmodsSem(semester))?.examDate : undefined;
    return date ? [{ code, date }] : [];
  });
  const exam = examCountdown(exams);
  const next = teachingOver(exams) ? null : nextClass(chosen);
  if (!next && !exam) return null;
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
      {exam && (
        <p className="m-0 flex items-start gap-2.5">
          <GraduationCap className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span>{exam}</span>
        </p>
      )}
    </div>
  );
}
