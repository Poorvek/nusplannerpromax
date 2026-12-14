import { activeInSemester, type Plan, type Semester } from '@plannerpromax/domain';
import { lessonGroups, solveChoices, type Lesson, type ModuleDetail, type PlacedLesson, type SemesterData } from '@plannerpromax/nusmods';
import { useEffect, useMemo, useState } from 'react';
import { getModule } from '@/lib/nusmods';

/** NUSMods semester number for a plan semester; special terms use NUSMods' 3 and 4. */
export const nusmodsSem = (s: Semester) => (s.type === 3 ? 3 : s.type);

/** A course's data for one plan semester. Special terms use NUSMods' Special Term I, else Special Term II. */
export const termData = (detail: ModuleDetail, sem: Semester): SemesterData | undefined =>
  detail.semesterData.find((d) => d.semester === nusmodsSem(sem)) ?? (sem.type === 3 ? detail.semesterData.find((d) => d.semester === 4) : undefined);

export type Loaded = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; detail: ModuleDetail; lessons: Lesson[]; acadYear: string };

/** Exam date and length, only when NUSMods has this semester's own year: an older year's dates would be wrong. */
export const examOf = (l: Loaded | undefined, sem: Semester) => {
  const d = l?.status === 'ready' && l.acadYear === sem.nusmodsYear ? termData(l.detail, sem) : undefined;
  return d?.examDate ? { date: d.examDate, duration: d.examDuration ?? 120 } : undefined;
};

/** Loads NUSMods data (cached by getModule) for the courses planned in one semester. */
export function useSemesterLessons(plan: Plan, sem: Semester) {
  const startYear = Number(sem.nusmodsYear.slice(0, 4));
  const codes = useMemo(() => plan.modules.filter((m) => activeInSemester(m, sem.id) && !m.exchange).map((m) => m.code), [plan.modules, sem.id]);
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});

  useEffect(() => {
    let cancelled = false;
    setLoaded(Object.fromEntries(codes.map((c) => [c, { status: 'loading' } as Loaded])));
    for (const code of codes) {
      getModule(startYear, code)
        .then(({ value, acadYear }) => {
          const lessons = termData(value, sem)?.timetable ?? [];
          if (!cancelled) setLoaded((p) => ({ ...p, [code]: { status: 'ready', detail: value, lessons, acadYear } }));
        })
        .catch((e: Error) => !cancelled && setLoaded((p) => ({ ...p, [code]: { status: 'error', message: e.message } })));
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codes.join(','), startYear, sem.id]);

  const saved = plan.timetable[sem.id]?.modules ?? {};
  const ready = codes.flatMap((code) => {
    const l = loaded[code];
    return l?.status === 'ready' && l.lessons.length > 0 ? [{ code, lessons: l.lessons }] : [];
  });
  // Classes the student has not picked are chosen so that nothing clashes, when that is possible.
  const choices = useMemo(() => solveChoices(ready, saved), [loaded, saved, codes.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The lessons the student attends: one class per lesson type of each course. */
  const chosen = useMemo(() => {
    const out: (PlacedLesson & { code: string })[] = [];
    for (const code of codes) {
      const l = loaded[code];
      const choice = choices[code];
      if (l?.status !== 'ready' || !choice) continue;
      for (const [type, classes] of Object.entries(lessonGroups(l.lessons))) {
        for (const lesson of classes[choice[type]!] ?? []) out.push({ ...lesson, code });
      }
    }
    return out;
  }, [codes, loaded, choices]);

  return { codes, loaded, saved, choices, startYear, chosen };
}
