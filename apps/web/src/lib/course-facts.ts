import type { CurriculumData } from '@plannerpromax/curriculum';
import { codesInText, coreqTree, programmeEntry, studyYear, type CourseFacts, type Plan, type PrereqTree, type Semester } from '@plannerpromax/domain';
import { academicYear, type ModuleDetail } from '@plannerpromax/nusmods';
import { useEffect, useMemo, useState } from 'react';
import { catalogueFacts, useCurriculum } from './curriculum';
import { getModule, getModuleList } from './nusmods';

/**
 * Merges what NUSMods says about a course over the bundled catalogue: NUSMods is newer and has exam dates.
 * `year`: the academic year the course is planned in. An older year's exam dates would be wrong for it, so they are left out.
 */
export function factsFromDetail(detail: ModuleDetail, base?: CourseFacts, year?: number): CourseFacts {
  const exams: Record<number, string> = {};
  const examMinutes: Record<number, number> = {};
  const sameYear = year === undefined || !detail.acadYear || detail.acadYear.startsWith(String(year));
  for (const s of detail.semesterData) {
    if (!sameYear || !s.examDate) continue;
    exams[s.semester] = s.examDate;
    if (s.examDuration) examMinutes[s.semester] = s.examDuration;
  }
  const hours = Array.isArray(detail.workload) ? detail.workload.reduce((n, h) => n + h, 0) : 0;
  return {
    prereqTree: (detail.prereqTree as PrereqTree | undefined) ?? base?.prereqTree ?? null,
    programmeEntry: detail.prerequisite ? programmeEntry(detail.prerequisite) : base?.programmeEntry,
    coreqTree: detail.corequisite ? coreqTree(detail.corequisite) : base?.coreqTree,
    offered: detail.semesterData.length ? detail.semesterData.map((s) => s.semester) : base?.offered,
    preclusions: detail.preclusion ? codesInText(detail.preclusion, detail.moduleCode) : base?.preclusions,
    exams,
    examMinutes,
    su: detail.attributes ? detail.attributes.su === true : undefined,
    csu: detail.gradingBasisDescription ? /satisfactory/i.test(detail.gradingBasisDescription) : undefined,
    weeklyHours: hours > 0 ? hours : undefined,
  };
}

/** The course list for exactly that year; null when it isn't published yet or can't be reached. */
async function listFor(year: number) {
  const list = await getModuleList(year).catch(() => null);
  return list?.acadYear === academicYear(year) ? list.value : null;
}

/**
 * "AY2026/27" when that year's course list is out without this course, though one of the two years before had it.
 * NUSMods keeps a page for a dropped course, so only the lists tell. Courses it never lists (much of medicine and law) are left alone.
 */
async function unlistedIn(year: number, code: string): Promise<string | undefined> {
  const has = (list: Awaited<ReturnType<typeof listFor>>) => list?.some((m) => m.moduleCode === code);
  if (has(await listFor(year)) !== false) return undefined;
  if (!has(await listFor(year - 1)) && !has(await listFor(year - 2))) return undefined;
  return `AY${year}/${String(year + 1).slice(2)}`;
}

const CONCURRENCY = 4;

/**
 * Course facts for every module in a plan. Starts from the bundled catalogue (works offline),
 * then fills in from NUSMods, cached in IndexedDB, as responses arrive. `open`: a course being looked at, checked however old it is.
 */
export function useCourseFacts(plan: Plan, semesters: readonly Semester[], open?: string) {
  const curriculum = useCurriculum();
  const data: CurriculumData | null = curriculum.status === 'ready' ? curriculum.data : null;
  const [live, setLive] = useState<Record<string, CourseFacts>>({});

  const wanted = useMemo(() => {
    const out = new Map<string, number>();
    for (const m of plan.modules) {
      // Finished courses only matter this academic year, while they can still be S/U'd.
      if (m.final && m.code !== open && studyYear(m.sem) < studyYear(plan.currentSem)) continue;
      const sem = semesters.find((s) => s.id === m.sem);
      out.set(m.code, Number(sem?.nusmodsYear.slice(0, 4) ?? plan.matricYear));
    }
    return out;
  }, [plan.modules, plan.matricYear, plan.currentSem, semesters, open]);

  useEffect(() => {
    let cancelled = false;
    // moving a course to another academic year must reload its exams and prerequisites
    const queue = [...wanted].filter(([code, year]) => !live[`${year}:${code}`]);
    const worker = async () => {
      for (let next = queue.shift(); next && !cancelled; next = queue.shift()) {
        const [code, year] = next;
        // Future years are not on NUSMods yet: fall back to the latest year that is.
        for (const y of [year, year - 1, year - 2]) {
          try {
            const { value } = await getModule(y, code);
            const removed = await unlistedIn(year, code);
            const facts = { ...factsFromDetail(value, data ? catalogueFacts(data, code) : undefined, year), unlistedIn: removed };
            if (!cancelled) setLive((prev) => ({ ...prev, [`${year}:${code}`]: facts }));
            break;
          } catch {
            // offline or unknown on NUSMods for this year: try an earlier one, else the catalogue facts stand
          }
        }
      }
    };
    void Promise.all(Array.from({ length: CONCURRENCY }, worker));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, data]);

  return useMemo(() => {
    return (code: string): CourseFacts | undefined => live[`${wanted.get(code)}:${code}`] ?? (data ? catalogueFacts(data, code) : undefined);
  }, [live, data, wanted]);
}
