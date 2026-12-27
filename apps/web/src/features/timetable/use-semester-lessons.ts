import { activeInSemester, type Plan, type Semester } from '@plannerpromax/domain';
import { lessonGroups, solveChoices, taughtLessons, type Lesson, type ModuleDetail, type PlacedLesson, type SemesterData } from '@plannerpromax/nusmods';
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

/**
 * Loads NUSMods data (cached by getModule) for one semester's courses.
 * `codes` are the ones being taken. `taught` are ones the student teaches: on the timetable, never in the plan.
 */
export function useSemesterLessons(plan: Plan, sem: Semester) {
  const startYear = Number(sem.nusmodsYear.slice(0, 4));
  const codes = useMemo(() => plan.modules.filter((m) => activeInSemester(m, sem.id) && !m.exchange).map((m) => m.code), [plan.modules, sem.id]);
  const entry = plan.timetable[sem.id];
  // A course that is also being taken this semester counts as taken.
  const taught = useMemo(() => Object.keys(entry?.ta ?? {}).filter((c) => !codes.includes(c)), [entry?.ta, codes]);
  const hidden = useMemo(() => new Set(entry?.hidden), [entry?.hidden]);
  const all = [...codes, ...taught];
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});

  useEffect(() => {
    let cancelled = false;
    setLoaded(Object.fromEntries(all.map((c) => [c, { status: 'loading' } as Loaded])));
    for (const code of all) {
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
  }, [all.join(','), startYear, sem.id]);

  const saved = entry?.modules ?? {};
  const withLessons = (list: readonly string[]) =>
    list.flatMap((code) => {
      const l = loaded[code];
      return l?.status === 'ready' && l.lessons.length > 0 ? [{ code, lessons: l.lessons }] : [];
    });
  /** Classes the student teaches, less any hidden course. */
  const teaching = useMemo(
    () => withLessons(taught.filter((c) => !hidden.has(c))).flatMap(({ code, lessons }) => taughtLessons(lessons, entry!.ta![code]!).map((l) => ({ ...l, code }))),
    [loaded, taught, hidden, entry], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Classes the student has not picked are chosen so that nothing clashes, when that is possible.
  // Hidden courses take no time in the week, but keep their classes for when they are shown again.
  const choices = useMemo(
    () => ({
      ...solveChoices(withLessons(codes.filter((c) => hidden.has(c))), saved),
      ...solveChoices(withLessons(codes.filter((c) => !hidden.has(c))), saved, undefined, teaching),
    }),
    [loaded, saved, codes.join(','), hidden, teaching], // eslint-disable-line react-hooks/exhaustive-deps
  );

  /** The lessons on the timetable: one class per lesson type of each course taken, and the classes taught. */
  const chosen = useMemo(() => {
    const out: (PlacedLesson & { code: string })[] = [...teaching];
    for (const code of codes) {
      if (hidden.has(code)) continue;
      const l = loaded[code];
      const choice = choices[code];
      if (l?.status !== 'ready' || !choice) continue;
      for (const [type, classes] of Object.entries(lessonGroups(l.lessons))) {
        for (const lesson of classes[choice[type]!] ?? []) out.push({ ...lesson, code });
      }
    }
    return out;
  }, [codes, loaded, choices, hidden, teaching]);

  return { codes, taught, hidden, loaded, choices, startYear, chosen };
}
